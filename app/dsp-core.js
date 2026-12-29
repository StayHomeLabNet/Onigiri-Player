// Long-interval stereo WSOLA + 16-tap Blackman-Harris / 64-tap Kaiser windowed-sinc resampler,
// oversampled tube/tape harmonics, de-clipper, BS2B/Meier/ChuMoy crossfeed,
// lookahead True-Peak limiter, K-weighted LUFS metering, and Auto A4 pitch detector.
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

function besselI0(x) {
  let sum = 1, term = 1, k = 1;
  const halfX = x * 0.5;
  while (term > 1e-12 * sum && k < 40) {
    term *= (halfX / k) * (halfX / k);
    sum += term;
    k++;
  }
  return sum;
}

const ULTRA_SINC_TAPS = 64;
const ULTRA_SINC_HALF = ULTRA_SINC_TAPS / 2;
const ULTRA_SINC_PHASES = 256;
const ULTRA_SINC_TABLE = (() => {
  const beta = 8.0;
  const denom = besselI0(beta);
  const table = new Float64Array((ULTRA_SINC_PHASES + 1) * ULTRA_SINC_TAPS);
  for (let p = 0; p <= ULTRA_SINC_PHASES; p++) {
    const frac = p / ULTRA_SINC_PHASES;
    let sum = 0;
    for (let k = 0; k < ULTRA_SINC_TAPS; k++) {
      const x = (k - ULTRA_SINC_HALF + 1) - frac;
      const sinc = Math.abs(x) < 1e-9 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
      const norm = x / ULTRA_SINC_HALF;
      const arg = 1 - norm * norm;
      const w = arg <= 0 ? 0 : besselI0(beta * Math.sqrt(arg)) / denom;
      const v = sinc * w;
      table[p * ULTRA_SINC_TAPS + k] = v;
      sum += v;
    }
    for (let k = 0; k < ULTRA_SINC_TAPS; k++) table[p * ULTRA_SINC_TAPS + k] /= sum;
  }
  return table;
})();

class OnigiriPitchShifter {
  constructor(rate) {
    this.rate = rate;
    this.ultra = false;
    this.fadeLen = Math.max(512, Math.round(rate * .020));
    this.maxDrift = Math.max(256, Math.round(rate * .010));
    this.jumpMin = Math.max(256, Math.round(rate * .012));
    this.jumpMax = Math.max(1024, Math.round(rate * .032));
    this.corrStep = Math.max(1, Math.floor(rate / 24000));
    this.coarseStride = Math.max(2, Math.round(rate / 16000));
    this.inCap = this.fadeLen + this.jumpMax * 3 + this.maxDrift * 2 + 2048;
    this.outCap = this.fadeLen * 4 + 512;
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
    this.readPos = ULTRA_SINC_HALF;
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
      for (let i = 0; i < ULTRA_SINC_HALF; i++) {
        const idx = Math.max(0, this.readIn - ULTRA_SINC_HALF + i);
        outL[i] = l[idx];
        outR[i] = r[idx];
      }
      this.outWrite = ULTRA_SINC_HALF;
      this.readPos = ULTRA_SINC_HALF;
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
      const avail = this.inWrite - this.readIn - ULTRA_SINC_HALF;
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
    if (this.ultra) {
      const i = Math.floor(pos), pf = (pos - i) * ULTRA_SINC_PHASES, p0 = Math.floor(pf), alpha = pf - p0;
      const o0 = p0 * ULTRA_SINC_TAPS, o1 = o0 + ULTRA_SINC_TAPS, start = i - ULTRA_SINC_HALF + 1;
      let sum = 0;
      for (let k = 0; k < ULTRA_SINC_TAPS; k++) {
        sum += buf[start + k] * (ULTRA_SINC_TABLE[o0 + k] + (ULTRA_SINC_TABLE[o1 + k] - ULTRA_SINC_TABLE[o0 + k]) * alpha);
      }
      return sum;
    }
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
    const padHalf = this.ultra ? ULTRA_SINC_HALF : SINC_HALF;
    while (this.outWrite - this.readPos < padHalf + 1) {
      const needLookahead = this.frames > 0
        ? this.readIn + (ratio < 1 && this.readIn - this.nominalIn < -this.maxDrift ? this.jumpMax + this.fadeLen + ULTRA_SINC_HALF : this.fadeLen + ULTRA_SINC_HALF)
        : this.nominalIn + this.prefill;
      if (this.inWrite < needLookahead || !this.produceChunk(ratio)) break;
    }
    if (this.outWrite - this.readPos >= padHalf + 1) {
      this.samples[0] = this.sinc(this.outBuf[0], this.readPos);
      this.samples[1] = this.sinc(this.outBuf[1], this.readPos);
      this.readPos += ratio;
      if (this.readPos > this.fadeLen + ULTRA_SINC_HALF) {
        const consumed = Math.floor(this.readPos) - ULTRA_SINC_HALF;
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

function makeKWeightFilter(rate) {
  // ITU-R BS.1770-4 Stage 1 (high-shelf +4dB at ~1681Hz) + Stage 2 (RLB high-pass ~38Hz)
  const f0 = 1681.974450955533, G = 3.999843853973347, Q = 0.7071752369554196;
  const K = Math.tan(Math.PI * f0 / rate), Vh = 10 ** (G / 20), Vb = Math.pow(Vh, 0.4996667741545416);
  const a0 = 1 + K / Q + K * K;
  const s1 = {
    b0:(Vh + Vb * K / Q + K * K) / a0, b1:2 * (K * K - Vh) / a0, b2:(Vh - Vb * K / Q + K * K) / a0,
    a1:2 * (K * K - 1) / a0, a2:(1 - K / Q + K * K) / a0
  };
  const f1 = 38.13547087602444, Q1 = 0.5003270373238773, K1 = Math.tan(Math.PI * f1 / rate);
  const a0_1 = 1 + K1 / Q1 + K1 * K1;
  const s2 = {
    b0:1 / a0_1, b1:-2 / a0_1, b2:1 / a0_1,
    a1:2 * (K1 * K1 - 1) / a0_1, a2:(1 - K1 / Q1 + K1 * K1) / a0_1
  };
  return {s1, s2};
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
    this.lofiAlpha = 1 - Math.exp(-2 * Math.PI * 3400 / rate);
    this.warmAlpha = 1 - Math.exp(-2 * Math.PI * 2200 / rate);
    this.harmLpAlpha = 1 - Math.exp(-2 * Math.PI * Math.min(18000, rate * 0.42) / (rate * 4));
    this.chorusLines = [new Float32Array(2048),new Float32Array(2048)];
    this.chorusCursor = 0;
    this.chorusPhase = 0;
    this.panPhase = 0;
    this.prevIn = [0, 0];
    this.hpState = [0, 0];
    this.prevSat = [0, 0];
    this.airState = [0, 0];
    this.cfState = [0, 0];
    this.cfPrev = [0, 0];
    this.warmState = [0, 0];
    this.lofiState = [0, 0];
    this.harmPrev = [0, 0];
    this.harmLp = [0, 0];
    this.formantState = [0, 0];
    this.declipPrev = [[0, 0, 0], [0, 0, 0]];
    this.declipHold = [0, 0];

    // Lookahead True-Peak Limiter (1.5ms lookahead + 4x ISP Hermite check)
    this.limBufLen = 512;
    this.limLookahead = Math.max(16, Math.min(256, Math.round(rate * 0.0015)));
    this.limBuf = [new Float32Array(this.limBufLen), new Float32Array(this.limBufLen)];
    this.limCursor = 0;
    this.limGain = 1;
    this.limPrev = [0, 0];
    this.limRelease = Math.exp(-1 / (rate * 0.060));
    this.limAttack = 1 - Math.exp(-1 / Math.max(4, this.limLookahead * 0.5));

    // Metering state (ITU-R BS.1770-4 K-weighted LUFS, True Peak, Correlation, Crest)
    this.kw = makeKWeightFilter(rate);
    this.kwZ1 = [[0, 0], [0, 0]];
    this.kwZ2 = [[0, 0], [0, 0]];
    this.mWindow = new Float64Array(Math.max(8, Math.round(rate * 0.4 / 128)));
    this.mWindowIdx = 0;
    this.mSum = 0;
    this.iSum = 0;
    this.iCount = 0;
    this.truePeakLin = 0;
    this.truePeakHold = 0;
    this.meters = {lufsM:-70, lufsI:-70, truePeakDb:-90, crestDb:0, correlation:1};

    let wasmShifter = null;
    if (wasmBytes) {
      try { wasmShifter = new SignalsmithWasmShifter(rate, wasmBytes); } catch {}
    }
    this.wasmShifter = wasmShifter;
    this.sincShifter = new OnigiriPitchShifter(rate);
    this.shifter = this.wasmShifter || this.sincShifter;
    this.drySamples = new Float64Array(2);
  }
  resetMeters() {
    this.mWindow.fill(0);
    this.mWindowIdx = 0;
    this.mSum = 0;
    this.iSum = 0;
    this.iCount = 0;
    this.truePeakHold = 0;
    this.meters = {lufsM:-70, lufsI:-70, truePeakDb:-90, crestDb:0, correlation:1};
  }
  getMeters() {
    return {...this.meters};
  }
  process(input, output, ratio, normalize, exciter = 0, crossfeed = 0, extra = null) {
    if (!input?.length || !output?.length) return true;
    const in0 = input[0];
    const in1 = input[1] || in0;
    if (!in0?.length) {
      for (let ch = 0; ch < output.length; ch++) output[ch].fill(0);
      return true;
    }
    const useUltraSinc = extra?.resamplerQuality === 'ultra' || extra?.resamplerQuality === 1;
    if (useUltraSinc && this.shifter !== this.sincShifter) {
      this.sincShifter.ultra = true;
      this.sincShifter.reset();
      this.shifter = this.sincShifter;
    } else if (!useUltraSinc && this.wasmShifter && this.shifter !== this.wasmShifter) {
      this.wasmShifter.reset();
      this.shifter = this.wasmShifter;
    } else if (this.shifter === this.sincShifter) {
      this.sincShifter.ultra = useUltraSinc;
    }

    const tuned = Math.abs(ratio - 1) > .00001;
    const shifting = tuned || this.blend > 1e-5;
    if (!shifting && this.shifter.frames) { this.shifter.reset(); this.blend = 0; }
    const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));
    const warmth = clamp01(extra?.warmth);
    const lofi = clamp01(extra?.lofi);
    const chorus = clamp01(extra?.chorus);
    const autoPan = clamp01(extra?.autoPan);
    const tube = clamp01(extra?.harmonicTube);
    const tape = clamp01(extra?.harmonicTape);
    const osFactor = [1, 2, 4].includes(Number(extra?.oversampleHarmonics)) ? Number(extra?.oversampleHarmonics) : 2;
    const declip = clamp01(extra?.declipper);
    const formantPreserve = Boolean(extra?.formantPreserve);
    const phaseSign = extra?.phaseInvert ? -1 : 1;

    const cfModel = extra?.crossfeedModel || 'standard';
    const cfMode = extra?.crossfeedMode ?? 1;
    const cfAngle = Math.max(30, Math.min(60, Number(extra?.crossfeedAngle) || 30));
    const cfCutoffBase = Math.max(400, Math.min(1500, Number(extra?.crossfeedCutoff) || 700));
    let cfDelay = this.cfDelay, cfCutoff = 1200, cfDry = 1 - .22 * crossfeed, cfWet = .28 * crossfeed;
    if (cfModel === 'bs2b') {
      cfDelay = Math.max(1, Math.min(256, Math.round(this.rate * (0.00015 + 0.00022 * ((60 - cfAngle) / 30)))));
      cfCutoff = cfCutoffBase;
      cfDry = 1 - 0.30 * crossfeed; cfWet = 0.30 * crossfeed;
    } else if (cfModel === 'meier') {
      cfDelay = Math.max(1, Math.min(256, Math.round(this.rate * 0.00024)));
      cfCutoff = Math.min(950, cfCutoffBase);
      cfDry = 1 - 0.25 * crossfeed; cfWet = 0.25 * crossfeed;
    } else if (cfModel === 'chumoy') {
      cfDelay = Math.max(1, Math.min(256, Math.round(this.rate * 0.00030)));
      cfCutoff = Math.max(600, cfCutoffBase);
      cfDry = 1 - 0.33 * crossfeed; cfWet = 0.33 * crossfeed;
    } else {
      cfDelay = cfMode === 0 || cfMode === 'close' ? Math.max(1, Math.round(this.rate * .00018))
        : cfMode === 2 || cfMode === 'wide' ? Math.min(256, Math.round(this.rate * .00042))
        : this.cfDelay;
      cfCutoff = cfMode === 0 || cfMode === 'close' ? 1600 : cfMode === 2 || cfMode === 'wide' ? 950 : 1200;
    }
    const cfAlpha = 1 - Math.exp(-2 * Math.PI * cfCutoff / this.rate);

    const useLimiter = extra?.truePeakLimiter !== undefined ? Boolean(extra.truePeakLimiter) : false;
    const ceilingLin = Math.pow(10, Math.max(-3, Math.min(0, Number(extra?.limiterCeiling ?? -0.2))) / 20);

    const useExciter = exciter > .001;
    const useWarmth = warmth > .001;
    const useHarmonics = tube > .001 || tape > .001;
    const useLofi = lofi > .001;
    const useChorus = chorus > .001;
    const useDeclip = declip > .001;
    const useFormant = formantPreserve && tuned;
    const formantTiltAlpha = 1 - Math.exp(-2 * Math.PI * 1800 / this.rate);
    const formantGain = tuned ? Math.max(-0.35, Math.min(0.35, (1 - ratio) * 2.5)) : 0;

    const useAutoPan = autoPan > .001 && output.length > 1;
    const useCrossfeed = crossfeed > .001 && output.length > 1;
    const chorusStep = 2 * Math.PI * .35 / this.rate;
    const panStep = 2 * Math.PI * .14 / this.rate;

    let blockSqL = 0, blockSqR = 0, blockDot = 0, blockKw = 0, blockPeak = 0;
    const len = output[0].length;
    const {s1, s2} = this.kw;

    for (let i = 0; i < len; i++) {
      const raw0 = in0[i], raw1 = in1[i];
      const first = Number.isFinite(raw0) ? raw0 : 0;
      const second = Number.isFinite(raw1) ? raw1 : 0;
      const shifted = shifting ? this.shifter.process(first, second, ratio) : this.shifter.samples;
      const ready = tuned && this.shifter.frames >= 8;
      this.blend += (Number(ready) - this.blend) * .001;
      this.energy += ((first * first + second * second) * .5 - this.energy) / (this.rate * .35);
      const target = normalize && this.energy > .00004 ? Math.max(.25, Math.min(2, .14 / Math.sqrt(this.energy))) : 1;
      this.gain += (target - this.gain) / (this.rate * .2);
      const drySamples = this.drySamples;
      if (useChorus) this.chorusPhase = (this.chorusPhase + chorusStep) % (2 * Math.PI);
      if (useAutoPan) this.panPhase = (this.panPhase + panStep) % (2 * Math.PI);

      for (let channel = 0; channel < output.length; channel++) {
        let value = ((channel === 0 ? first : second) * (1 - this.blend) + shifted[channel] * this.blend) * this.gain;

        if (useDeclip) {
          const hist = this.declipPrev[channel];
          const absV = Math.abs(value);
          if (absV >= 0.985 && Math.abs(value - hist[2]) < 0.008) {
            this.declipHold[channel]++;
            const sign = value >= 0 ? 1 : -1;
            const slope = Math.min(0.18, Math.abs(hist[2] - hist[0]) * 0.5);
            const boost = Math.sin(Math.min(Math.PI, this.declipHold[channel] * 0.45)) * slope * declip;
            value = value + sign * boost;
          } else {
            this.declipHold[channel] = 0;
          }
          hist[0] = hist[1]; hist[1] = hist[2]; hist[2] = value;
        }

        if (useFormant) {
          this.formantState[channel] += formantTiltAlpha * (value - this.formantState[channel]);
          const high = value - this.formantState[channel];
          value += high * formantGain;
        }

        if (useWarmth) {
          const sat = Math.tanh(value * (1 + warmth * 1.4)) + warmth * .08 * value * value;
          this.warmState[channel] += this.warmAlpha * (sat - this.warmState[channel]);
          value = value * (1 - warmth * .45) + this.warmState[channel] * (warmth * .45);
        }

        if (useHarmonics) {
          const prev = this.harmPrev[channel];
          this.harmPrev[channel] = value;
          let acc = 0;
          const os = osFactor;
          for (let s = 1; s <= os; s++) {
            const x = prev + (value - prev) * (s / os);
            let y = x;
            if (tube > .001) {
              // Even-order triode warmth (asymmetric)
              const tDrive = 1 + tube * 1.8;
              const asym = Math.tanh(x * tDrive + tube * 0.12 * x * x) / tDrive;
              y = y * (1 - tube * 0.45) + asym * (tube * 0.45);
            }
            if (tape > .001) {
              // Odd-order tape saturation
              const pDrive = 1 + tape * 2.1;
              const sym = Math.tanh(y * pDrive) / Math.tanh(pDrive);
              y = y * (1 - tape * 0.5) + sym * (tape * 0.5);
            }
            this.harmLp[channel] += this.harmLpAlpha * (y - this.harmLp[channel]);
            acc = this.harmLp[channel];
          }
          value = acc;
        }

        if (useLofi) {
          const tapeSat = Math.tanh(value * (1 + lofi * 1.1));
          this.lofiState[channel] += (this.lofiAlpha * (1 - lofi * .45)) * (tapeSat - this.lofiState[channel]);
          value = value * (1 - lofi * .75) + this.lofiState[channel] * (lofi * .75);
        }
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
        if (useChorus) {
          this.chorusLines[channel][this.chorusCursor] = value;
          const mod = Math.sin(this.chorusPhase + channel * 1.8);
          const delaySamples = this.rate * (.009 + .004 * mod);
          const idx = (this.chorusCursor - delaySamples + 2048) % 2048;
          const i0 = Math.floor(idx), frac = idx - i0;
          const delayed = this.chorusLines[channel][i0] * (1 - frac) + this.chorusLines[channel][(i0 + 1) & 2047] * frac;
          value = value * (1 - chorus * .28) + delayed * (chorus * .36);
        }
        value *= phaseSign;
        drySamples[channel] = value;
        this.lines[channel][this.cursor] = value;
      }

      if (useCrossfeed) {
        for (let channel = 0; channel < 2; channel++) {
          const opposite = this.lines[1 - channel][(this.cursor - cfDelay) & 511];
          this.cfState[channel] += cfAlpha * (opposite - this.cfState[channel]);
          // Complementary low-shelf normalization avoids bass comb filtering
          const fed = cfModel === 'standard' ? this.cfState[channel] : (this.cfState[channel] * 0.85 + opposite * 0.15);
          drySamples[channel] = drySamples[channel] * cfDry + fed * cfWet;
        }
      }

      let outL = drySamples[0];
      let outR = output.length > 1 ? drySamples[1] : drySamples[0];
      if (useAutoPan) {
        const pan = Math.sin(this.panPhase) * autoPan * .55;
        outL *= (1 - Math.max(0, pan));
        outR *= (1 + Math.min(0, pan));
      }

      if (useLimiter) {
        // 4x oversampled inter-sample peak estimation + 1.5ms lookahead
        const pL = this.limPrev[0], pR = this.limPrev[1];
        this.limPrev[0] = outL; this.limPrev[1] = outR;
        let isp = Math.max(Math.abs(outL), Math.abs(outR));
        for (let k = 1; k < 4; k++) {
          const t = k * 0.25;
          const iL = pL + (outL - pL) * t + 0.125 * (outL - pL) * Math.sin(Math.PI * t);
          const iR = pR + (outR - pR) * t + 0.125 * (outR - pR) * Math.sin(Math.PI * t);
          const a = Math.max(Math.abs(iL), Math.abs(iR));
          if (a > isp) isp = a;
        }
        const targetLim = isp > ceilingLin ? ceilingLin / isp : 1;
        this.limGain = targetLim < this.limGain
          ? this.limGain + (targetLim - this.limGain) * this.limAttack
          : this.limGain * this.limRelease + targetLim * (1 - this.limRelease);

        this.limBuf[0][this.limCursor] = outL;
        this.limBuf[1][this.limCursor] = outR;
        const readIdx = (this.limCursor - this.limLookahead + this.limBufLen) & (this.limBufLen - 1);
        outL = Math.max(-ceilingLin, Math.min(ceilingLin, this.limBuf[0][readIdx] * this.limGain));
        outR = Math.max(-ceilingLin, Math.min(ceilingLin, this.limBuf[1][readIdx] * this.limGain));
        this.limCursor = (this.limCursor + 1) & (this.limBufLen - 1);
      }

      output[0][i] = outL;
      if (output.length > 1) output[1][i] = outR;

      // Metering accumulation
      const absMax = Math.max(Math.abs(outL), Math.abs(outR));
      if (absMax > blockPeak) blockPeak = absMax;
      blockSqL += outL * outL;
      blockSqR += outR * outR;
      blockDot += outL * outR;
      for (let ch = 0; ch < 2; ch++) {
        const x = ch === 0 ? outL : outR;
        const z1 = this.kwZ1[ch], z2 = this.kwZ2[ch];
        const w1 = x - s1.a1 * z1[0] - s1.a2 * z1[1];
        const y1 = s1.b0 * w1 + s1.b1 * z1[0] + s1.b2 * z1[1];
        z1[1] = z1[0]; z1[0] = w1;
        const w2 = y1 - s2.a1 * z2[0] - s2.a2 * z2[1];
        const y2 = s2.b0 * w2 + s2.b1 * z2[0] + s2.b2 * z2[1];
        z2[1] = z2[0]; z2[0] = w2;
        blockKw += y2 * y2;
      }

      this.cursor = (this.cursor + 1) & 511;
      if (useChorus) this.chorusCursor = (this.chorusCursor + 1) & 2047;
    }

    // Update block meters
    const meanKw = blockKw / Math.max(1, len);
    const oldM = this.mWindow[this.mWindowIdx];
    this.mWindow[this.mWindowIdx] = meanKw;
    this.mSum = Math.max(0, this.mSum - oldM + meanKw);
    this.mWindowIdx = (this.mWindowIdx + 1) % this.mWindow.length;
    const mAvg = this.mSum / this.mWindow.length;
    const lufsM = mAvg > 1e-10 ? Math.max(-70, -0.691 + 10 * Math.log10(mAvg)) : -70;
    if (meanKw > 1e-7) { this.iSum += meanKw; this.iCount++; }
    const iAvg = this.iCount > 0 ? this.iSum / this.iCount : 0;
    const lufsI = iAvg > 1e-10 ? Math.max(-70, -0.691 + 10 * Math.log10(iAvg)) : -70;
    this.truePeakHold = Math.max(blockPeak, this.truePeakHold * 0.992);
    const truePeakDb = this.truePeakHold > 1e-5 ? 20 * Math.log10(this.truePeakHold) : -90;
    const rmsLin = Math.sqrt((blockSqL + blockSqR) / Math.max(1, 2 * len));
    const rmsDb = rmsLin > 1e-5 ? 20 * Math.log10(rmsLin) : -90;
    const crestDb = blockPeak > 1e-5 && rmsLin > 1e-5 ? Math.max(0, 20 * Math.log10(blockPeak / rmsLin)) : 0;
    const denomCorr = Math.sqrt(blockSqL * blockSqR);
    const correlation = denomCorr > 1e-12 ? Math.max(-1, Math.min(1, blockDot / denomCorr)) : 1;
    this.meters = {
      lufsM:Number(lufsM.toFixed(1)),
      lufsI:Number(lufsI.toFixed(1)),
      truePeakDb:Number(truePeakDb.toFixed(1)),
      crestDb:Number(crestDb.toFixed(1)),
      correlation:Number(correlation.toFixed(2)),
      rmsDb:Number(rmsDb.toFixed(1))
    };

    return true;
  }
}

class OnigiriPitchDetector {
  // Estimates the A4 reference pitch (400..466 Hz) from FFT magnitude bins or PCM buffer
  static detectA4FromSpectrum(bins, sampleRate, fftSize) {
    if (!bins?.length || !sampleRate || !fftSize) return {a4Hz:440, confidence:0};
    const binHz = sampleRate / fftSize;
    const minBin = Math.max(1, Math.floor(100 / binHz));
    const maxBin = Math.min(bins.length - 1, Math.ceil(2200 / binHz));
    const hist = new Float64Array(121); // -60 to +60 cents around 440Hz
    let totalWeight = 0;
    for (let i = minBin + 1; i < maxBin - 1; i++) {
      const m = bins[i];
      if (m <= 0 || m < bins[i - 1] || m < bins[i + 1]) continue;
      // Parabolic peak interpolation
      const alpha = bins[i - 1], beta = m, gamma = bins[i + 1];
      const denom = alpha - 2 * beta + gamma;
      const p = denom !== 0 ? 0.5 * (alpha - gamma) / denom : 0;
      const freq = (i + Math.max(-0.5, Math.min(0.5, p))) * binHz;
      const midiFloat = 69 + 12 * Math.log2(freq / 440);
      const nearestMidi = Math.round(midiFloat);
      const centsDev = (midiFloat - nearestMidi) * 100; // -50..+50
      const idx = Math.round(centsDev) + 60;
      if (idx >= 0 && idx < hist.length) {
        const w = m * m;
        hist[idx] += w;
        if (idx > 0) hist[idx - 1] += w * 0.5;
        if (idx + 1 < hist.length) hist[idx + 1] += w * 0.5;
        totalWeight += w;
      }
    }
    if (totalWeight <= 1e-9) return {a4Hz:440, confidence:0};
    let bestIdx = 60, bestVal = -1;
    for (let i = 10; i < hist.length - 10; i++) {
      const smoothed = hist[i - 1] * 0.5 + hist[i] + hist[i + 1] * 0.5;
      if (smoothed > bestVal) { bestVal = smoothed; bestIdx = i; }
    }
    const cents = bestIdx - 60;
    const a4Hz = Number((440 * Math.pow(2, cents / 1200)).toFixed(1));
    const confidence = Math.min(1, Number(((bestVal / (totalWeight * 1.5)) * 2.5).toFixed(2)));
    return {a4Hz, cents, confidence};
  }
  static detectA4FromPCM(samples, sampleRate) {
    if (!samples?.length || samples.length < 2048) return {a4Hz:440, confidence:0};
    const N = 4096;
    const re = new Float64Array(N), im = new Float64Array(N);
    const start = Math.max(0, Math.floor((samples.length - N) / 2));
    const len = Math.min(N, samples.length - start);
    for (let i = 0; i < len; i++) {
      const w = 0.5 * (1 - Math.cos(2 * Math.PI * i / (len - 1)));
      re[i] = samples[start + i] * w;
    }
    // Simple radix-2 Cooley-Tukey FFT
    for (let i = 1, j = 0; i < N; i++) {
      let bit = N >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
    }
    for (let size = 2; size <= N; size <<= 1) {
      const half = size >> 1, step = -2 * Math.PI / size;
      for (let i = 0; i < N; i += size) {
        for (let k = 0; k < half; k++) {
          const ang = step * k, wr = Math.cos(ang), wi = Math.sin(ang);
          const tr = re[i + k + half] * wr - im[i + k + half] * wi;
          const ti = re[i + k + half] * wi + im[i + k + half] * wr;
          re[i + k + half] = re[i + k] - tr; im[i + k + half] = im[i + k] - ti;
          re[i + k] += tr; im[i + k] += ti;
        }
      }
    }
    const mag = new Float64Array(N >> 1);
    for (let i = 0; i < mag.length; i++) mag[i] = Math.hypot(re[i], im[i]);
    return OnigiriPitchDetector.detectA4FromSpectrum(mag, sampleRate, N);
  }
}

globalThis.OnigiriDSPCore = OnigiriDSPCore;
globalThis.OnigiriPitchDetector = OnigiriPitchDetector;
