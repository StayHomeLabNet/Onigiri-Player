'use strict';

// Session Ramping scheduler for BrainwaveEngine using Web Audio AudioParam ramps.
(function (root) {
  const PRESETS = Object.freeze({
    deepMeditation: {
      id: 'deepMeditation',
      ja: '深い瞑想 (20分)',
      en: 'Deep Meditation (20 min)',
      carrierHz: 432,
      octaveDown: false,
      mode: 'binaural',
      endWithBell: true,
      phases: [
        { labelJa: '下降', labelEn: 'Descent', durationSec: 300, startHz: 14, endHz: 6 },
        { labelJa: '維持', labelEn: 'Sustain', durationSec: 720, startHz: 6, endHz: 6 },
        { labelJa: '上昇', labelEn: 'Ascent', durationSec: 180, startHz: 6, endHz: 12 }
      ]
    },
    quickRelax: {
      id: 'quickRelax',
      ja: 'クイックリラックス (10分)',
      en: 'Quick Relax (10 min)',
      carrierHz: 528,
      octaveDown: false,
      mode: 'binaural',
      endWithBell: true,
      phases: [
        { labelJa: '下降', labelEn: 'Descent', durationSec: 120, startHz: 14, endHz: 10 },
        { labelJa: '維持', labelEn: 'Sustain', durationSec: 360, startHz: 10, endHz: 10 },
        { labelJa: '上昇', labelEn: 'Ascent', durationSec: 120, startHz: 10, endHz: 12 }
      ]
    },
    focus40: {
      id: 'focus40',
      ja: '集中 40Hz (25分)',
      en: 'Focus 40Hz (25 min)',
      carrierHz: 432,
      octaveDown: true,
      mode: 'isochronic',
      endWithBell: true,
      phases: [
        { labelJa: '導入', labelEn: 'Ramp-in', durationSec: 60, startHz: 15, endHz: 40 },
        { labelJa: '維持', labelEn: 'Sustain', durationSec: 1440, startHz: 40, endHz: 40 }
      ]
    }
  });

  class RampingScheduler {
    constructor({ engine, onTick, onComplete, onStateChange } = {}) {
      this.engine = engine || null;
      this.onTick = onTick;
      this.onComplete = onComplete;
      this.onStateChange = onStateChange;
      this.presetId = 'deepMeditation';
      this.customPresets = {};
      this.endWithBell = true;
      this.status = 'idle'; // 'idle' | 'running' | 'paused' | 'completed'
      this.elapsedSec = 0;
      this._lastGainLevel = undefined;
      this._lastToneShape = undefined;
      this._lastPulseShape = undefined;
      this._startedAt = 0;
      this._uiTimer = null;
      this._doneTimer = null;
    }

    allPresets() {
      return { ...PRESETS, ...this.customPresets };
    }

    setCustomPresets(list = []) {
      const next = {};
      for (const item of Array.isArray(list) ? list : []) {
        if (!item?.id || !Array.isArray(item.phases) || !item.phases.length) continue;
        next[item.id] = {
          id: item.id,
          ja: item.name || item.ja || item.id,
          en: item.name || item.en || item.id,
          custom: true,
          carrierHz: Number(item.carrierHz) || 432,
          octaveDown: Boolean(item.octaveDown),
          mode: item.mode || 'binaural',
          endWithBell: item.endWithBell !== false,
          phases: item.phases.map(ph => ({
            labelJa: ph.labelJa || 'フェーズ',
            labelEn: ph.labelEn || 'Phase',
            durationSec: Math.max(10, Number(ph.durationSec) || 60),
            startHz: Math.min(45, Math.max(0.5, Number(ph.startHz) || 10)),
            endHz: Math.min(45, Math.max(0.5, Number(ph.endHz) || 10))
          }))
        };
      }
      this.customPresets = next;
      if (!this.allPresets()[this.presetId]) {
        this.setPreset('deepMeditation');
      }
    }

    get preset() {
      return this.allPresets()[this.presetId] || PRESETS.deepMeditation;
    }

    get totalSec() {
      return this.preset.phases.reduce((sum, p) => sum + p.durationSec, 0);
    }

    currentElapsed(nowMs = Date.now()) {
      if (this.status !== 'running') return this.elapsedSec;
      return Math.min(this.totalSec, this.elapsedSec + Math.max(0, (nowMs - this._startedAt) / 1000));
    }

    phaseAt(sec = this.currentElapsed()) {
      let cursor = 0;
      const phases = this.preset.phases;
      for (let i = 0; i < phases.length; i++) {
        const phase = phases[i];
        if (sec <= cursor + phase.durationSec) {
          return { index: i, labelJa: phase.labelJa, labelEn: phase.labelEn, phase };
        }
        cursor += phase.durationSec;
      }
      const last = phases[phases.length - 1];
      return { index: Math.max(0, phases.length - 1), labelJa: last?.labelJa || '', labelEn: last?.labelEn || '', phase: last };
    }

    deltaAt(sec = this.currentElapsed()) {
      let cursor = 0;
      const phases = this.preset.phases;
      for (const phase of phases) {
        if (sec <= cursor + phase.durationSec) {
          const frac = phase.durationSec > 0 ? Math.max(0, (sec - cursor) / phase.durationSec) : 0;
          return phase.startHz + (phase.endHz - phase.startHz) * frac;
        }
        cursor += phase.durationSec;
      }
      return phases[phases.length - 1]?.endHz ?? 10;
    }

    setPreset(presetId) {
      const target = this.allPresets()[presetId];
      if (!target) return;
      if (this.status !== 'idle') this.reset();
      this.presetId = presetId;
      this.endWithBell = target.endWithBell !== false;
      this.onStateChange?.(this);
    }

    start(gainLevel) {
      this.elapsedSec = 0;
      this._begin(2.0, gainLevel);
    }

    resume(gainLevel) {
      if (this.status !== 'paused') return;
      this._begin(0.8, gainLevel);
    }

    seek(sec) {
      const target = Math.min(this.totalSec, Math.max(0, Number(sec) || 0));
      this.elapsedSec = target;
      if (this.status === 'running') {
        this._begin(0.15, this._lastGainLevel);
      } else {
        if (this.status === 'completed' && target < this.totalSec) this.status = 'paused';
        this.onTick?.(this);
      }
    }

    _begin(fadeInSec, gainLevel) {
      this._clearTimers();
      this._lastGainLevel = gainLevel ?? this._lastGainLevel;
      const remaining = Math.max(0, this.totalSec - this.elapsedSec);
      if (remaining <= 0) {
        this._finish();
        return;
      }
      const p = this.preset;
      if (this.engine) {
        this.engine.scheduleDeltaRamp(p.phases, this.elapsedSec, fadeInSec, 3.0, {
          carrierHz: p.carrierHz,
          octaveDown: p.octaveDown,
          mode: p.mode,
          deltaHz: this.deltaAt(this.elapsedSec),
          toneShape: this._lastToneShape,
          pulseShape: this._lastPulseShape,
          gainLevel: gainLevel ?? this._lastGainLevel ?? this.engine.gainLevel
        });
      }
      this._startedAt = Date.now();
      this.status = 'running';
      this._uiTimer = setInterval(() => this.onTick?.(this), 250);
      this._doneTimer = setTimeout(() => this._finish(), Math.ceil(remaining * 1000));
      this.onStateChange?.(this);
      this.onTick?.(this);
    }

    updateControls({ gainLevel, toneShape, pulseShape } = {}) {
      if (gainLevel !== undefined) this._lastGainLevel = gainLevel;
      if (toneShape !== undefined) this._lastToneShape = toneShape;
      if (pulseShape !== undefined) this._lastPulseShape = pulseShape;
      if (this.status === 'running' && this.engine?.setLiveControls) {
        const remainingSec = Math.max(0, this.totalSec - this.currentElapsed());
        this.engine.setLiveControls({
          gainLevel: this._lastGainLevel,
          toneShape: this._lastToneShape,
          pulseShape: this._lastPulseShape,
          remainingSec
        });
      }
    }

    pause() {
      if (this.status !== 'running') return;
      this.elapsedSec = this.currentElapsed();
      this._clearTimers();
      this.engine?.stop(0.3);
      this.status = 'paused';
      this.onStateChange?.(this);
      this.onTick?.(this);
    }

    reset() {
      this._clearTimers();
      if (this.status === 'running') this.engine?.stop(0.3);
      this.elapsedSec = 0;
      this.status = 'idle';
      this.onStateChange?.(this);
      this.onTick?.(this);
    }

    _finish() {
      this._clearTimers();
      this.elapsedSec = this.totalSec;
      this.status = 'completed';
      if (this.engine) this.engine.running = false;
      this.onStateChange?.(this);
      this.onTick?.(this);
      this.onComplete?.({ endWithBell: this.endWithBell, preset: this.preset });
    }

    _clearTimers() {
      if (this._uiTimer) { clearInterval(this._uiTimer); this._uiTimer = null; }
      if (this._doneTimer) { clearTimeout(this._doneTimer); this._doneTimer = null; }
    }
  }

  const exported = { RampingScheduler, PRESETS };
  if (typeof module !== 'undefined' && module.exports) module.exports = exported;
  else root.OnigiriRamping = exported;
})(typeof globalThis !== 'undefined' ? globalThis : this);
