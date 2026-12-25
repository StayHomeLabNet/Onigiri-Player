// Long-interval stereo WSOLA + 16-tap Blackman-Harris windowed-sinc resampler.
// Eliminates cubic-interpolation aliasing hiss and short-lag comb-filter artifacts.
const SINC_TAPS = 16;
const SINC_HALF = SINC_TAPS / 2;
const SINC_PHASES = 256;
const SINC_TABLE = (() => {
  const table = new Float64Array((SINC_PHASES + 1) * SINC_TAPS);
  for (let p = 0; p <= SINC_PHASES; p++) {
    const frac = p / SINC_PHASES;
    let sum = 0;
    for (let k = 0; k < SINC_TAPS; k++) {
      const x = (k - SINC_HALF + 1) - frac;
      const sinc = Math.abs(x) < 1e-9 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
      const u = (x + SINC_HALF) / SINC_TAPS;
      const w = u <= 0 || u >= 1 ? 0 : 0.35875 - 0.48829 * Math.cos(2 * Math.PI * u) + 0.14128 * Math.cos(4 * Math.PI * u) - 0.01168 * Math.cos(6 * Math.PI * u);
      const v = sinc * w;
      table[p * SINC_TAPS + k] = v;
      sum += v;
    }
    for (let k = 0; k < SINC_TAPS; k++) table[p * SINC_TAPS + k] /= sum;
  }
  return table;
})();

class OnigiriPitchShifter {
  constructor(rate) {
    this.rate = rate;
    this.fadeLen = Math.max(512, Math.round(rate * .020));
    this.maxDrift = Math.max(256, Math.round(rate * .010));
    this.jumpMin = Math.max(256, Math.round(rate * .012));
    this.jumpMax = Math.max(1024, Math.round(rate * .032));
    this.corrStep = Math.max(1, Math.floor(rate / 24000));
    this.coarseStride = Math.max(2, Math.round(rate / 16000));
    this.inCap = this.fadeLen + this.jumpMax * 3 + this.maxDrift * 2 + 2048;
    this.outCap = this.fadeLen * 4 + 256;
    this.prefill = this.jumpMax + this.fadeLen + this.maxDrift + 128;
    this.fadeIn = Float64Array.from({length:this.fadeLen}, (_, i) => .5 * (1 - Math.cos(Math.PI * i / this.fadeLen)));
    this.inBuf = [new Float64Array(this.inCap), new Float64Array(this.inCap)];
    this.outBuf = [new Float64Array(this.outCap), new Float64Array(this.outCap)];
    this.samples = new Float64Array(2);
    this.reset();
  }
  reset() {
    this.frames = 0;
    this.inWrite = 0;
    this.readIn = this.jumpMax + this.maxDrift;
    this.nominalIn = this.readIn;
    this.outWrite = 0;
    this.readPos = SINC_HALF;
    this.inBuf[0].fill(0);
    this.inBuf[1].fill(0);
    this.outBuf[0].fill(0);
    this.outBuf[1].fill(0);
  }
  bestMatch(nat, dir) {
    const ov = this.fadeLen;
    const minPos = dir < 0 ? Math.max(0, nat - this.jumpMax) : Math.min(this.inWrite - ov - 1, nat + this.jumpMin);
    const maxPos = dir < 0 ? Math.max(0, nat - this.jumpMin) : Math.min(this.inWrite - ov - 1, nat + this.jumpMax);
    if (minPos >= maxPos) return Math.max(0, Math.min(this.inWrite - ov - 1, minPos));
    const l = this.inBuf[0], r = this.inBuf[1];
    const step = this.corrStep;
    let natEnergy = 0;
    for (let i = 0; i < ov; i += step) {
      const a = l[nat + i], b = r[nat + i];
      natEnergy += a * a + b * b;
    }
    if (natEnergy < 1e-12) return Math.round((minPos + maxPos) * .5);
    const scoreAt = (pos, st, refEnergy) => {
      let dot = 0, candEnergy = 0;
      for (let i = 0; i < ov; i += st) {
        const la = l[pos + i], ra = r[pos + i];
        dot += la * l[nat + i] + ra * r[nat + i];
        candEnergy += la * la + ra * ra;
      }
      return candEnergy > 1e-12 ? dot / Math.sqrt(candEnergy * refEnergy) : -1;
    };
    let bestPos = Math.round((minPos + maxPos) * .5), bestScore = -Infinity;
    for (let pos = minPos; pos <= maxPos; pos += this.coarseStride) {
      const score = scoreAt(pos, step, natEnergy);
      if (score > bestScore) { bestScore = score; bestPos = pos; }
    }
    const fineStep = Math.max(1, Math.floor(step / 2));
    let fineNatEnergy = 0;
    for (let i = 0; i < ov; i += fineStep) {
      const a = l[nat + i], b = r[nat + i];
      fineNatEnergy += a * a + b * b;
    }
    const fineMin = Math.max(minPos, bestPos - this.coarseStride);
    const fineMax = Math.min(maxPos, bestPos + this.coarseStride);
    bestScore = -Infinity;
    for (let pos = fineMin; pos <= fineMax; pos++) {
      const score = scoreAt(pos, fineStep, fineNatEnergy);
      if (score > bestScore) { bestScore = score; bestPos = pos; }
    }
    return bestPos;
  }
  produceChunk(ratio) {
    const l = this.inBuf[0], r = this.inBuf[1], outL = this.outBuf[0], outR = this.outBuf[1];
    if (this.frames === 0) {
      for (let i = 0; i < SINC_HALF; i++) {
        const idx = Math.max(0, this.readIn - SINC_HALF + i);
        outL[i] = l[idx];
        outR[i] = r[idx];
      }
      this.outWrite = SINC_HALF;
      this.readPos = SINC_HALF;
    }
    const drift = this.readIn - this.nominalIn;
    const needBack = ratio > 1 && drift > this.maxDrift;
    const needFwd = ratio < 1 && drift < -this.maxDrift;
    if (needBack || needFwd) {
      const target = this.bestMatch(this.readIn, needBack ? -1 : 1);
      const ov = this.fadeLen;
      const base = this.outWrite;
      for (let i = 0; i < ov; i++) {
        const w = this.fadeIn[i], inv = 1 - w;
        outL[base + i] = l[this.readIn + i] * inv + l[target + i] * w;
        outR[base + i] = r[this.readIn + i] * inv + r[target + i] * w;
      }
      this.outWrite += ov;
      this.readIn = target + ov;
      this.nominalIn += ov / ratio;
      this.frames++;
    } else {
      const avail = this.inWrite - this.readIn - SINC_HALF;
      const chunk = Math.min(128, avail);
      if (chunk <= 0) return false;
      outL.set(l.subarray(this.readIn, this.readIn + chunk), this.outWrite);
      outR.set(r.subarray(this.readIn, this.readIn + chunk), this.outWrite);
      this.outWrite += chunk;
      this.readIn += chunk;
      this.nominalIn += chunk / ratio;
      this.frames++;
    }
    const drop = Math.max(0, Math.min(Math.floor(this.nominalIn), this.readIn) - this.jumpMax - 16);
    if (drop > 1024) {
      this.inBuf[0].copyWithin(0, drop, this.inWrite);
      this.inBuf[1].copyWithin(0, drop, this.inWrite);
      this.inWrite -= drop;
      this.readIn -= drop;
      this.nominalIn -= drop;
    }
    return true;
  }
  sinc(buf, pos) {
    const i = Math.floor(pos), pf = (pos - i) * SINC_PHASES, p0 = Math.floor(pf), alpha = pf - p0;
    const o0 = p0 * SINC_TAPS, o1 = o0 + SINC_TAPS, start = i - SINC_HALF + 1;
    let sum = 0;
    for (let k = 0; k < SINC_TAPS; k++) {
      sum += buf[start + k] * (SINC_TABLE[o0 + k] + (SINC_TABLE[o1 + k] - SINC_TABLE[o0 + k]) * alpha);
    }
    return sum;
  }
  process(left, right, ratio) {
    if (this.inWrite >= this.inCap) {
      const drop = Math.max(1, this.inWrite - this.prefill - this.jumpMax);
      this.inBuf[0].copyWithin(0, drop, this.inWrite);
      this.inBuf[1].copyWithin(0, drop, this.inWrite);
      this.inWrite -= drop;
      this.readIn = Math.max(this.jumpMax, this.readIn - drop);
      this.nominalIn = Math.max(this.jumpMax, this.nominalIn - drop);
    }
    this.inBuf[0][this.inWrite] = left;
    this.inBuf[1][this.inWrite] = right;
    this.inWrite++;
    while (this.outWrite - this.readPos < SINC_HALF + 1) {
      const needLookahead = this.frames > 0
        ? this.readIn + (ratio < 1 && this.readIn - this.nominalIn < -this.maxDrift ? this.jumpMax + this.fadeLen + SINC_HALF : this.fadeLen + SINC_HALF)
        : this.nominalIn + this.prefill;
      if (this.inWrite < needLookahead || !this.produceChunk(ratio)) break;
    }
    if (this.outWrite - this.readPos >= SINC_HALF + 1) {
      this.samples[0] = this.sinc(this.outBuf[0], this.readPos);
      this.samples[1] = this.sinc(this.outBuf[1], this.readPos);
      this.readPos += ratio;
      if (this.readPos > this.fadeLen) {
        const consumed = Math.floor(this.readPos) - SINC_HALF;
        if (consumed > 0) {
          this.outBuf[0].copyWithin(0, consumed, this.outWrite);
          this.outBuf[1].copyWithin(0, consumed, this.outWrite);
          this.outWrite -= consumed;
          this.readPos -= consumed;
        }
      }
    } else {
      this.samples[0] = 0;
      this.samples[1] = 0;
    }
    return this.samples;
  }
}
class SignalsmithWasmShifter {
  constructor(rate, wasmBytes) {
    this.rate = rate;
    this.blockSize = 128;
    let mem;
    const imports = {
      env: { emscripten_notify_memory_growth: () => {} },
      wasi_snapshot_preview1: {
        random_get: (ptr, len) => {
          const view = new Uint8Array(mem.buffer, ptr, len);
          for (let i = 0; i < len; i++) view[i] = (Math.random() * 256) | 0;
          return 0;
        },
        fd_close: () => 0, fd_write: () => 0, fd_seek: () => 0
      }
    };
    const inst = new WebAssembly.Instance(new WebAssembly.Module(wasmBytes), imports);
    this.exports = inst.exports;
    mem = this.exports.memory;
    this.exports._initialize?.();
    this.ptr = this.exports.stretch_create(rate);
    this.inPtrL = this.exports.stretch_in_ptr(this.ptr, 0) >> 2;
    this.inPtrR = this.exports.stretch_in_ptr(this.ptr, 1) >> 2;
    this.outPtrL = this.exports.stretch_out_ptr(this.ptr, 0) >> 2;
    this.outPtrR = this.exports.stretch_out_ptr(this.ptr, 1) >> 2;
    this.inL = new Float32Array(this.blockSize);
    this.inR = new Float32Array(this.blockSize);
    this.outL = new Float32Array(this.blockSize);
    this.outR = new Float32Array(this.blockSize);
    this.samples = new Float64Array(2);
    this.memBuf = null;
    this.memF32 = null;
    this.lastRatio = 0;
    this.reset();
  }
  _mem() {
    const buf = this.exports.memory.buffer;
    if (this.memBuf !== buf) {
      this.memBuf = buf;
      this.memF32 = new Float32Array(buf);
    }
    return this.memF32;
  }
  reset() {
    this.frames = 0;
    this.cursor = 0;
    this.lastRatio = 0;
    this.inL.fill(0);
    this.inR.fill(0);
    this.outL.fill(0);
    this.outR.fill(0);
    this.exports.stretch_reset(this.ptr);
  }
  process(left, right, ratio) {
    this.samples[0] = this.outL[this.cursor];
    this.samples[1] = this.outR[this.cursor];
    this.inL[this.cursor] = left;
    this.inR[this.cursor] = right;
    if (++this.cursor === this.blockSize) {
      if (Math.abs(ratio - this.lastRatio) > 1e-6) {
        this.exports.stretch_set_factor(this.ptr, ratio);
        this.lastRatio = ratio;
      }
      const f32Before = this._mem();
      f32Before.set(this.inL, this.inPtrL);
      f32Before.set(this.inR, this.inPtrR);
      this.exports.stretch_process(this.ptr, this.blockSize);
      const f32After = this._mem();
      this.outL.set(f32After.subarray(this.outPtrL, this.outPtrL + this.blockSize));
      this.outR.set(f32After.subarray(this.outPtrR, this.outPtrR + this.blockSize));
      this.cursor = 0;
      this.frames++;
    }
    return this.samples;
  }
}

function loadDefaultStretchWasm() {
  if (typeof require !== 'function') return null;
  try {
    return require('node:fs').readFileSync(require('node:path').join(__dirname, 'vendor', 'signalsmith-stretch.wasm'));
  } catch { return null; }
}

class OnigiriDSPCore {
  constructor(rate, wasmBytes = loadDefaultStretchWasm()) {
    this.rate = rate;
    this.lines = [new Float32Array(512),new Float32Array(512)];
    this.cursor = 0;
    this.energy = 0;
    this.gain = 1;
    this.blend = 0;
    this.hpAlpha = Math.exp(-2 * Math.PI * 5500 / rate);
    this.airAlpha = Math.exp(-2 * Math.PI * 11000 / rate);
    this.cfAlpha = 1 - Math.exp(-2 * Math.PI * 1200 / rate);
    this.cfDelay = Math.max(1, Math.min(256, Math.round(rate * .00026)));
    this.prevIn = [0, 0];
    this.hpState = [0, 0];
    this.prevSat = [0, 0];
    this.airState = [0, 0];
    this.cfState = [0, 0];
    let shifter = null;
    if (wasmBytes) {
      try { shifter = new SignalsmithWasmShifter(rate, wasmBytes); } catch {}
    }
    this.shifter = shifter || new OnigiriPitchShifter(rate);
    this.drySamples = new Float64Array(2);
  }
  process(input, output, ratio, normalize, exciter = 0, crossfeed = 0) {
    if (!input?.length || !output?.length) return true;
    const in0 = input[0];
    const in1 = input[1] || in0;
    if (!in0?.length) {
      for (let ch = 0; ch < output.length; ch++) output[ch].fill(0);
      return true;
    }
    const tuned = Math.abs(ratio - 1) > .00001;
    const shifting=tuned || this.blend>1e-5;
    if(!shifting && this.shifter.frames){this.shifter.reset();this.blend=0;}
    const useExciter = exciter > .001;
    const useCrossfeed = crossfeed > .001 && output.length > 1;
    const cfDry = 1 - .22 * crossfeed, cfWet = .28 * crossfeed;
    for (let i = 0; i < output[0].length; i++) {
      const raw0 = in0[i], raw1 = in1[i];
      const first = Number.isFinite(raw0) ? raw0 : 0;
      const second = Number.isFinite(raw1) ? raw1 : 0;
      const shifted=shifting ? this.shifter.process(first,second,ratio) : this.shifter.samples;
      const ready=tuned && this.shifter.frames>=8;
      this.blend += (Number(ready) - this.blend) * .001;
      this.energy += ((first * first + second * second) * .5 - this.energy) / (this.rate * .35);
      const target = normalize && this.energy > .00004 ? Math.max(.25, Math.min(2, .14 / Math.sqrt(this.energy))) : 1;
      this.gain += (target - this.gain) / (this.rate * .2);
      const drySamples = this.drySamples;
      for (let channel = 0; channel < output.length; channel++) {
        let value = ((channel === 0 ? first : second) * (1 - this.blend) + shifted[channel] * this.blend) * this.gain;
        if (useExciter) {
          const hp = this.hpAlpha * (this.hpState[channel] + value - this.prevIn[channel]);
          this.prevIn[channel] = value;
          this.hpState[channel] = hp;
          const harmonics = Math.tanh(hp * 2.4) + .12 * hp * hp - hp * .6;
          const air = this.airAlpha * (this.airState[channel] + harmonics - this.prevSat[channel]);
          this.prevSat[channel] = harmonics;
          this.airState[channel] = air;
          value += air * exciter * .42;
        }
        drySamples[channel] = value;
        this.lines[channel][this.cursor] = value;
      }
      if (useCrossfeed) {
        for (let channel = 0; channel < 2; channel++) {
          const opposite = this.lines[1 - channel][(this.cursor - this.cfDelay) & 511];
          this.cfState[channel] += this.cfAlpha * (opposite - this.cfState[channel]);
          output[channel][i] = drySamples[channel] * cfDry + this.cfState[channel] * cfWet;
        }
      } else {
        for (let channel = 0; channel < output.length; channel++) output[channel][i] = drySamples[channel];
      }
      this.cursor = (this.cursor + 1) & 511;
    }
    return true;
  }
}

globalThis.OnigiriDSPCore = OnigiriDSPCore;
