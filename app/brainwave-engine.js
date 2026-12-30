'use strict';

// Independent FX-bypassed brainwave tone generator (Bus B).
// Supports Pure, Binaural (strict L/R via ChannelMergerNode), Monaural, and Isochronic pulse modes.
(function (root) {
  const MODES = ['pure', 'binaural', 'monaural', 'isochronic'];
  const MAX_SAFE_GAIN = 0.5; // -6 dBFS safety ceiling

  function clamp(value, min, max, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  }

  function computeFrequencies(carrierHz, deltaHz, mode = 'binaural', octaveDown = false) {
    const base = clamp(carrierHz, 20, 2000, 432);
    const carrier = octaveDown ? base / 2 : base;
    const delta = clamp(deltaHz, 0.5, 45, 10);
    if (mode === 'pure' || mode === 'isochronic') {
      return { carrier, left: carrier, right: carrier, delta: mode === 'pure' ? 0 : delta };
    }
    const left = Math.max(20, carrier - delta / 2);
    const right = carrier + delta / 2;
    return { carrier, left, right, delta };
  }

  function cancelAndHold(param, now) {
    if (typeof param.cancelAndHoldAtTime === 'function') {
      param.cancelAndHoldAtTime(now);
    } else {
      param.cancelScheduledValues(now);
      param.setValueAtTime(param.value, now);
    }
  }

  function rampParam(param, value, rampSeconds, now) {
    cancelAndHold(param, now);
    if (rampSeconds <= 0) {
      param.setValueAtTime(value, now);
    } else {
      param.linearRampToValueAtTime(value, now + rampSeconds);
    }
  }

  function routingTargets(mode) {
    if (mode === 'pure') return { lToL: 1, lToR: 1, rToL: 0, rToR: 0, pulse: 1, lfoDepth: 0 };
    if (mode === 'binaural') return { lToL: 1, lToR: 0, rToL: 0, rToR: 1, pulse: 1, lfoDepth: 0 };
    if (mode === 'monaural') return { lToL: 0.5, lToR: 0.5, rToL: 0.5, rToR: 0.5, pulse: 1, lfoDepth: 0 };
    return { lToL: 1, lToR: 1, rToL: 0, rToR: 0, pulse: 0.5, lfoDepth: 0.5 };
  }

  class BrainwaveEngine {
    constructor(context, destination) {
      this.context = context;
      this.destination = destination;
      this.mode = 'pure';
      this.carrierHz = 528;
      this.deltaHz = 10;
      this.octaveDown = false;
      this.toneShape = 'sine';
      this.pulseShape = 'soft';
      this.gainLevel = 0;
      this.running = false;
      this._nodes = null;
      this._checkTimer = null;
      this._checkNodes = null;
    }

    _ensureNodes() {
      if (this._nodes) return this._nodes;
      const ctx = this.context;
      const merger = ctx.createChannelMerger(2);
      const fadeGain = ctx.createGain();
      fadeGain.gain.value = 0;

      const oscL = ctx.createOscillator();
      const oscR = ctx.createOscillator();
      oscL.type = 'sine';
      oscR.type = 'sine';
      let warmWave = null;
      if (typeof ctx.createPeriodicWave === 'function') {
        try {
          warmWave = ctx.createPeriodicWave(new Float32Array([0, 0, 0, 0]), new Float32Array([0, 1, 0.08, 0.025]));
        } catch {}
      }

      // Per-channel routing gains into ChannelMergerNode(2)
      const lToL = ctx.createGain();
      const lToR = ctx.createGain();
      const rToL = ctx.createGain();
      const rToR = ctx.createGain();

      // Isochronic amplitude-modulation stage
      const pulseGain = ctx.createGain();
      pulseGain.gain.value = 1;
      const lfoOsc = ctx.createOscillator();
      lfoOsc.type = 'sine';
      const lfoFilter = ctx.createBiquadFilter();
      lfoFilter.type = 'lowpass';
      lfoFilter.frequency.value = 100;
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.value = 0;

      lfoOsc.connect(lfoFilter).connect(lfoDepth).connect(pulseGain.gain);

      oscL.connect(pulseGain);
      pulseGain.connect(lToL).connect(merger, 0, 0);
      pulseGain.connect(lToR).connect(merger, 0, 1);
      oscR.connect(rToL).connect(merger, 0, 0);
      oscR.connect(rToR).connect(merger, 0, 1);

      merger.connect(fadeGain).connect(this.destination);

      const initRoute = routingTargets(this.mode);
      lToL.gain.value = initRoute.lToL;
      lToR.gain.value = initRoute.lToR;
      rToL.gain.value = initRoute.rToL;
      rToR.gain.value = initRoute.rToR;
      pulseGain.gain.value = initRoute.pulse;
      lfoDepth.gain.value = initRoute.lfoDepth;

      const initFreq = computeFrequencies(this.carrierHz, this.deltaHz, this.mode, this.octaveDown);
      oscL.frequency.value = initFreq.left;
      oscR.frequency.value = initFreq.right;
      lfoOsc.frequency.value = Math.max(0.5, initFreq.delta);
      lfoFilter.frequency.value = Math.min(120, Math.max(80, initFreq.delta * 2.5));

      oscL.start();
      oscR.start();
      lfoOsc.start();

      this._nodes = { oscL, oscR, warmWave, lToL, lToR, rToL, rToR, pulseGain, lfoOsc, lfoFilter, lfoDepth, fadeGain, merger };
      this._applyShapes();
      return this._nodes;
    }

    _applyShapes() {
      if (!this._nodes) return;
      const { oscL, oscR, warmWave, lfoOsc, lfoFilter } = this._nodes;
      if (this.toneShape === 'warm') {
        if (warmWave && typeof oscL.setPeriodicWave === 'function') {
          oscL.setPeriodicWave(warmWave);
          oscR.setPeriodicWave(warmWave);
        } else {
          oscL.type = 'triangle';
          oscR.type = 'triangle';
        }
      } else {
        oscL.type = 'sine';
        oscR.type = 'sine';
      }
      lfoOsc.type = this.pulseShape === 'sharp' ? 'square' : 'sine';
      const cutoff = this.pulseShape === 'sharp'
        ? Math.min(240, Math.max(110, this.deltaHz * 5))
        : Math.min(120, Math.max(80, this.deltaHz * 2.5));
      lfoFilter.frequency.setTargetAtTime(cutoff, this.context.currentTime, 0.02);
    }

    _applyRouting(rampSeconds = 0.05) {
      if (!this._nodes) return;
      const { lToL, lToR, rToL, rToR, pulseGain, lfoDepth } = this._nodes;
      const now = this.context.currentTime;
      const dur = Math.max(0.01, rampSeconds);
      const t = routingTargets(this.mode);
      rampParam(lToL.gain, t.lToL, dur, now);
      rampParam(lToR.gain, t.lToR, dur, now);
      rampParam(rToL.gain, t.rToL, dur, now);
      rampParam(rToR.gain, t.rToR, dur, now);
      rampParam(pulseGain.gain, t.pulse, dur, now);
      rampParam(lfoDepth.gain, t.lfoDepth, dur, now);
    }

    _applyFrequencies(rampSeconds = 0.04) {
      if (!this._nodes) return;
      const { left, right, delta } = computeFrequencies(this.carrierHz, this.deltaHz, this.mode, this.octaveDown);
      const { oscL, oscR, lfoOsc, lfoFilter } = this._nodes;
      const now = this.context.currentTime;
      const dur = Math.max(0.005, rampSeconds);
      for (const [param, val] of [[oscL.frequency, left], [oscR.frequency, right], [lfoOsc.frequency, Math.max(0.5, delta)]]) {
        rampParam(param, val, dur, now);
      }
      lfoFilter.frequency.setTargetAtTime(Math.min(120, Math.max(80, delta * 2.5)), now, 0.02);
    }

    setParams({ carrierHz, deltaHz, mode, octaveDown, toneShape, pulseShape, gainLevel, fadeSeconds = 0.06 } = {}) {
      const prevMode = this.mode;
      const prevToneShape = this.toneShape;
      const prevPulseShape = this.pulseShape;
      if (carrierHz !== undefined) this.carrierHz = clamp(carrierHz, 20, 2000, this.carrierHz);
      if (deltaHz !== undefined) this.deltaHz = clamp(deltaHz, 0.5, 45, this.deltaHz);
      if (mode !== undefined && MODES.includes(mode)) this.mode = mode;
      if (octaveDown !== undefined) this.octaveDown = Boolean(octaveDown);
      if (toneShape === 'sine' || toneShape === 'warm') this.toneShape = toneShape;
      if (pulseShape === 'soft' || pulseShape === 'sharp') this.pulseShape = pulseShape;
      if (gainLevel !== undefined) this.gainLevel = Math.min(MAX_SAFE_GAIN, Math.max(0, Number(gainLevel) || 0));

      if (this.gainLevel <= 0 && !this._nodes) return;
      const isNew = !this._nodes;
      const nodes = this._ensureNodes();
      if (!isNew && (this.toneShape !== prevToneShape || this.pulseShape !== prevPulseShape)) this._applyShapes();
      if (!isNew && this.mode !== prevMode) this._applyRouting(Math.max(0.06, fadeSeconds));
      if (!isNew) this._applyFrequencies(Math.max(0.03, fadeSeconds));

      const now = this.context.currentTime;
      const targetGain = Math.min(MAX_SAFE_GAIN, this.gainLevel);
      rampParam(nodes.fadeGain.gain, targetGain, clamp(fadeSeconds, 0.05, 2.0, 0.06), now);
      this.running = targetGain > 0;
    }

    scheduleDeltaRamp(phases, startOffsetSec = 0, fadeInSec = 2.0, fadeOutSec = 3.0, params = null) {
      const prevMode = this.mode;
      const prevToneShape = this.toneShape;
      const prevPulseShape = this.pulseShape;
      if (params) {
        if (params.carrierHz !== undefined) this.carrierHz = clamp(params.carrierHz, 20, 2000, this.carrierHz);
        if (params.deltaHz !== undefined) this.deltaHz = clamp(params.deltaHz, 0.5, 45, this.deltaHz);
        if (params.mode !== undefined && MODES.includes(params.mode)) this.mode = params.mode;
        if (params.octaveDown !== undefined) this.octaveDown = Boolean(params.octaveDown);
        if (params.toneShape === 'sine' || params.toneShape === 'warm') this.toneShape = params.toneShape;
        if (params.pulseShape === 'soft' || params.pulseShape === 'sharp') this.pulseShape = params.pulseShape;
        if (params.gainLevel !== undefined) this.gainLevel = Math.min(MAX_SAFE_GAIN, Math.max(0, Number(params.gainLevel) || 0));
      }
      const isNew = !this._nodes;
      const nodes = this._ensureNodes();
      if (!isNew && (this.toneShape !== prevToneShape || this.pulseShape !== prevPulseShape)) this._applyShapes();
      if (!isNew && this.mode !== prevMode) this._applyRouting(0.06);

      const now = this.context.currentTime;
      const total = phases.reduce((sum, p) => sum + p.durationSec, 0);
      const remaining = Math.max(0, total - startOffsetSec);
      if (remaining <= 0) return;

      const wasSilent = isNew || (!this.running && nodes.fadeGain.gain.value <= 0.001);
      const freqAlignSec = wasSilent ? 0 : Math.min(0.05, remaining * 0.2);

      const setRamp = (param, base, sign) => {
        cancelAndHold(param, now);
        let cursor = 0;
        let initialDelta = phases[0].startHz;
        for (const phase of phases) {
          if (startOffsetSec <= cursor + phase.durationSec) {
            const frac = phase.durationSec > 0 ? Math.max(0, (startOffsetSec - cursor) / phase.durationSec) : 0;
            initialDelta = phase.startHz + (phase.endHz - phase.startHz) * frac;
            break;
          }
          cursor += phase.durationSec;
        }
        const startFreq = Math.max(20, base + sign * initialDelta);
        if (freqAlignSec > 0) {
          param.linearRampToValueAtTime(startFreq, now + freqAlignSec);
        } else {
          param.setValueAtTime(startFreq, now);
        }
        cursor = 0;
        for (const phase of phases) {
          const phaseEnd = cursor + phase.durationSec;
          if (phaseEnd > startOffsetSec) {
            const dt = Math.max(freqAlignSec, phaseEnd - startOffsetSec);
            param.linearRampToValueAtTime(Math.max(20, base + sign * phase.endHz), now + dt);
          }
          cursor = phaseEnd;
        }
      };

      const { carrier } = computeFrequencies(this.carrierHz, this.deltaHz, this.mode, this.octaveDown);
      if (this.mode === 'binaural' || this.mode === 'monaural') {
        setRamp(nodes.oscL.frequency, carrier, -0.5);
        setRamp(nodes.oscR.frequency, carrier, 0.5);
      } else if (this.mode === 'isochronic') {
        rampParam(nodes.oscL.frequency, carrier, freqAlignSec, now);
        setRamp(nodes.lfoOsc.frequency, 0, 1);
      }

      const hasExplicitGain = this.gainLevel !== undefined && this.gainLevel !== null;
      const targetGain = Math.min(MAX_SAFE_GAIN, Math.max(0, hasExplicitGain ? Number(this.gainLevel) : 0.2));
      const actualFadeIn = Math.min(fadeInSec, remaining * 0.4);
      const actualFadeOut = Math.min(fadeOutSec, remaining * 0.5);
      cancelAndHold(nodes.fadeGain.gain, now);
      nodes.fadeGain.gain.linearRampToValueAtTime(targetGain, now + Math.max(0.05, actualFadeIn));
      if (remaining > actualFadeOut + 0.1) {
        nodes.fadeGain.gain.setValueAtTime(targetGain, now + remaining - actualFadeOut);
      }
      nodes.fadeGain.gain.linearRampToValueAtTime(0, now + remaining);
      this.running = true;
    }

    setLiveControls({ gainLevel, toneShape, pulseShape, remainingSec = 0, fadeOutSec = 3.0 } = {}) {
      const prevToneShape = this.toneShape;
      const prevPulseShape = this.pulseShape;
      if (toneShape === 'sine' || toneShape === 'warm') this.toneShape = toneShape;
      if (pulseShape === 'soft' || pulseShape === 'sharp') this.pulseShape = pulseShape;
      if (gainLevel !== undefined) {
        this.gainLevel = Math.min(MAX_SAFE_GAIN, Math.max(0, Number(gainLevel) || 0));
      }
      if (!this._nodes) return;
      if (this.toneShape !== prevToneShape || this.pulseShape !== prevPulseShape) {
        this._applyShapes();
      }
      if (gainLevel !== undefined && this.running) {
        const now = this.context.currentTime;
        const targetGain = Math.min(MAX_SAFE_GAIN, Math.max(0, this.gainLevel));
        const rem = Math.max(0, Number(remainingSec) || 0);
        cancelAndHold(this._nodes.fadeGain.gain, now);
        if (rem <= 0.08) {
          this._nodes.fadeGain.gain.linearRampToValueAtTime(0, now + Math.max(0.02, rem));
        } else {
          const rampDur = Math.min(0.06, rem * 0.25);
          const actualFadeOut = Math.min(fadeOutSec, rem * 0.5);
          if (rem <= actualFadeOut) {
            const fadedTarget = targetGain * (rem / Math.max(0.05, actualFadeOut));
            this._nodes.fadeGain.gain.linearRampToValueAtTime(fadedTarget, now + rampDur);
            this._nodes.fadeGain.gain.linearRampToValueAtTime(0, now + rem);
          } else {
            this._nodes.fadeGain.gain.linearRampToValueAtTime(targetGain, now + rampDur);
            this._nodes.fadeGain.gain.setValueAtTime(targetGain, now + rem - actualFadeOut);
            this._nodes.fadeGain.gain.linearRampToValueAtTime(0, now + rem);
          }
        }
      }
    }

    stop(fadeSeconds = 0.3) {
      if (!this._nodes) return;
      const now = this.context.currentTime;
      const dur = clamp(fadeSeconds, 0.05, 2.0, 0.3);
      const { oscL, oscR, lfoOsc, fadeGain } = this._nodes;
      for (const param of [oscL.frequency, oscR.frequency, lfoOsc.frequency]) {
        cancelAndHold(param, now);
      }
      rampParam(fadeGain.gain, 0, dur, now);
      this.running = false;
    }

    testChannels(onDone) {
      this.stopChannelTest();
      const ctx = this.context;
      const now = ctx.currentTime;
      const merger = ctx.createChannelMerger(2);
      const oscL = ctx.createOscillator(), oscR = ctx.createOscillator();
      const gL = ctx.createGain(), gR = ctx.createGain();
      oscL.frequency.value = 400;
      oscR.frequency.value = 400;
      gL.gain.value = 0;
      gR.gain.value = 0;

      // Left channel: 0.0s -> 1.0s
      gL.gain.setValueAtTime(0, now);
      gL.gain.linearRampToValueAtTime(0.22, now + 0.03);
      gL.gain.setValueAtTime(0.22, now + 0.97);
      gL.gain.linearRampToValueAtTime(0, now + 1.0);

      // 0.2s silence, then Right channel: 1.2s -> 2.2s
      gR.gain.setValueAtTime(0, now + 1.2);
      gR.gain.linearRampToValueAtTime(0.22, now + 1.23);
      gR.gain.setValueAtTime(0.22, now + 2.17);
      gR.gain.linearRampToValueAtTime(0, now + 2.2);

      oscL.connect(gL).connect(merger, 0, 0);
      oscR.connect(gR).connect(merger, 0, 1);
      merger.connect(this.destination);

      oscL.start(now);
      oscL.stop(now + 1.02);
      oscR.start(now + 1.2);
      oscR.stop(now + 2.22);

      this._checkNodes = { oscL, oscR, gL, gR, merger };
      this._checkTimer = setTimeout(() => {
        this.stopChannelTest();
        onDone?.();
      }, 2300);
    }

    stopChannelTest() {
      if (this._checkTimer) { clearTimeout(this._checkTimer); this._checkTimer = null; }
      if (!this._checkNodes) return;
      const { oscL, oscR, gL, gR, merger } = this._checkNodes;
      try { oscL.stop(); } catch {}
      try { oscR.stop(); } catch {}
      oscL.disconnect(); oscR.disconnect();
      gL.disconnect(); gR.disconnect(); merger.disconnect();
      this._checkNodes = null;
    }

    dispose() {
      this.stopChannelTest();
      if (!this._nodes) return;
      const { oscL, oscR, lfoOsc, merger, fadeGain } = this._nodes;
      try { oscL.stop(); } catch {}
      try { oscR.stop(); } catch {}
      try { lfoOsc.stop(); } catch {}
      merger.disconnect();
      fadeGain.disconnect();
      this._nodes = null;
      this.running = false;
    }
  }

  const exported = { BrainwaveEngine, MODES, MAX_SAFE_GAIN, computeFrequencies };
  if (typeof module !== 'undefined' && module.exports) module.exports = exported;
  else root.OnigiriBrainwave = exported;
})(typeof globalThis !== 'undefined' ? globalThis : this);
