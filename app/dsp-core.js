// Stereo WSOLA + Catmull-Rom cubic resampling pitch shifter.
// Preserves transients, timbre, and stereo phase coherence without phase-vocoder artifacts.
class OnigiriPitchShifter {
  constructor(rate) {
    this.rate = rate;
    this.overlap = Math.max(256, Math.round(rate * .014));
    this.winLen = this.overlap * 2;
    this.searchRadius = Math.max(128, Math.round(rate * .012));
    this.step = Math.max(1, Math.floor(rate / 48000));
    this.inCap = this.winLen + this.searchRadius * 2 + this.overlap * 4;
    this.outCap = this.overlap * 4 + 16;
    this.fadeIn = Float64Array.from({length:this.overlap}, (_, i) => .5 * (1 - Math.cos(Math.PI * i / this.overlap)));
    this.inBuf = [new Float64Array(this.inCap), new Float64Array(this.inCap)];
    this.outBuf = [new Float64Array(this.outCap), new Float64Array(this.outCap)];
    this.samples = new Float64Array(2);
    this.reset();
  }
  reset() {
    this.frames = 0;
    this.inWrite = 0;
    this.nominalPos = this.searchRadius;
    this.naturalPos = this.searchRadius;
    this.outWrite = 0;
    this.readPos = 1;
    this.inBuf[0].fill(0);
    this.inBuf[1].fill(0);
    this.outBuf[0].fill(0);
    this.outBuf[1].fill(0);
  }
  bestMatch(nominal, natural) {
    const ov = this.overlap, step = this.step;
    const minPos = Math.max(0, nominal - this.searchRadius);
    const maxPos = Math.min(this.inWrite - this.winLen, nominal + this.searchRadius);
    if (minPos >= maxPos) return Math.max(0, Math.min(this.inWrite - this.winLen, nominal));
    const l = this.inBuf[0], r = this.inBuf[1];
    let natEnergy = 0;
    for (let i = 0; i < ov; i += step) {
      const a = l[natural + i], b = r[natural + i];
      natEnergy += a * a + b * b;
    }
    if (natEnergy < 1e-12) return Math.max(minPos, Math.min(maxPos, nominal));
    const scoreAt = pos => {
      let dot = 0, candEnergy = 0;
      for (let i = 0; i < ov; i += step) {
        const la = l[pos + i], ra = r[pos + i];
        dot += la * l[natural + i] + ra * r[natural + i];
        candEnergy += la * la + ra * ra;
      }
      return candEnergy > 1e-12 ? dot / Math.sqrt(candEnergy * natEnergy) : -1;
    };
    let bestPos = Math.max(minPos, Math.min(maxPos, nominal)), bestScore = -Infinity;
    for (let pos = minPos; pos <= maxPos; pos += 2) {
      const score = scoreAt(pos);
      if (score > bestScore) { bestScore = score; bestPos = pos; }
    }
    const fineMin = Math.max(minPos, bestPos - 1), fineMax = Math.min(maxPos, bestPos + 1);
    for (let pos = fineMin; pos <= fineMax; pos++) {
      const score = scoreAt(pos);
      if (score > bestScore) { bestScore = score; bestPos = pos; }
    }
    return bestPos;
  }
  wsolaFrame(ratio) {
    const ov = this.overlap;
    const nominal = Math.round(this.nominalPos);
    const bestPos = this.frames === 0 ? Math.max(0, Math.min(this.inWrite - this.winLen, nominal)) : this.bestMatch(nominal, this.naturalPos);
    const l = this.inBuf[0], r = this.inBuf[1], outL = this.outBuf[0], outR = this.outBuf[1];
    const nat = this.naturalPos;
    if (this.frames === 0) {
      outL[0] = l[bestPos]; outR[0] = r[bestPos];
      this.outWrite = 1;
      this.readPos = 1;
    }
    const base = this.outWrite;
    for (let i = 0; i < ov; i++) {
      const w = this.fadeIn[i], inv = 1 - w;
      outL[base + i] = l[nat + i] * inv + l[bestPos + i] * w;
      outR[base + i] = r[nat + i] * inv + r[bestPos + i] * w;
    }
    this.outWrite += ov;
    this.naturalPos = bestPos + ov;
    this.nominalPos += ov / ratio;
    this.frames++;
    const drop = Math.max(0, Math.min(Math.floor(this.nominalPos) - this.searchRadius, this.naturalPos - this.searchRadius));
    if (drop > 256) {
      this.inBuf[0].copyWithin(0, drop, this.inWrite);
      this.inBuf[1].copyWithin(0, drop, this.inWrite);
      this.inWrite -= drop;
      this.nominalPos -= drop;
      this.naturalPos -= drop;
    }
  }
  cubic(buf, pos) {
    const i = Math.floor(pos), t = pos - i;
    const p0 = buf[i - 1], p1 = buf[i], p2 = buf[i + 1], p3 = buf[i + 2];
    return p1 + .5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
  }
  process(left, right, ratio) {
    if (this.inWrite >= this.inCap) {
      const drop = Math.max(1, this.inWrite - this.winLen - this.searchRadius);
      this.inBuf[0].copyWithin(0, drop, this.inWrite);
      this.inBuf[1].copyWithin(0, drop, this.inWrite);
      this.inWrite -= drop;
      this.nominalPos = Math.max(this.searchRadius, this.nominalPos - drop);
      this.naturalPos = Math.max(0, this.naturalPos - drop);
    }
    this.inBuf[0][this.inWrite] = left;
    this.inBuf[1][this.inWrite] = right;
    this.inWrite++;
    while (this.outWrite - this.readPos < 4 && this.inWrite - Math.round(this.nominalPos) >= this.winLen + this.searchRadius && this.inWrite - this.naturalPos >= this.overlap) {
      this.wsolaFrame(ratio);
    }
    if (this.outWrite - this.readPos >= 4) {
      this.samples[0] = this.cubic(this.outBuf[0], this.readPos);
      this.samples[1] = this.cubic(this.outBuf[1], this.readPos);
      this.readPos += ratio;
      const consumed = Math.floor(this.readPos) - 1;
      if (consumed > 0) {
        this.outBuf[0].copyWithin(0, consumed, this.outWrite);
        this.outBuf[1].copyWithin(0, consumed, this.outWrite);
        this.outWrite -= consumed;
        this.readPos -= consumed;
      }
    } else {
      this.samples[0] = 0;
      this.samples[1] = 0;
    }
    return this.samples;
  }
}
class OnigiriDSPCore {
  constructor(rate) {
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
    this.shifter = new OnigiriPitchShifter(rate);
    this.drySamples = new Float64Array(2);
  }
  process(input, output, ratio, normalize, exciter = 0, crossfeed = 0) {
    if (!input?.length || !output?.length) return true;
    const tuned = Math.abs(ratio - 1) > .00001;
    const shifting=tuned || this.blend>1e-5;
    if(!shifting && this.shifter.frames){this.shifter.reset();this.blend=0;}
    const useExciter = exciter > .001;
    const useCrossfeed = crossfeed > .001 && output.length > 1;
    const cfDry = 1 - .22 * crossfeed, cfWet = .28 * crossfeed;
    for (let i = 0; i < output[0].length; i++) {
      const first = input[0][i], second = (input[1] || input[0])[i];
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
