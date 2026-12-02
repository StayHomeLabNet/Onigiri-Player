class OnigiriDSPCore {
  constructor(rate) {
    this.rate = rate;
    this.lines = [new Float32Array(8192),new Float32Array(8192)];
    this.cursor = 0;
    this.phase = 0;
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
  }
  sample(line, position) {
    const first = Math.floor(position);
    const t = position - first;
    const y0 = line[(first - 1) & 8191];
    const y1 = line[first & 8191];
    const y2 = line[(first + 1) & 8191];
    const y3 = line[(first + 2) & 8191];
    const c1 = .5 * (y2 - y0);
    const c2 = y0 - 2.5 * y1 + 2 * y2 - .5 * y3;
    const c3 = .5 * (y3 - y0) + 1.5 * (y1 - y2);
    return ((c3 * t + c2) * t + c1) * t + y1;
  }
  process(input, output, ratio, normalize, exciter = 0, crossfeed = 0) {
    if (!input?.length || !output?.length) return true;
    const tuned = Math.abs(ratio - 1) > .00001;
    const span = Math.min(4096, Math.round(this.rate * .044));
    const useExciter = exciter > .001;
    const useCrossfeed = crossfeed > .001 && output.length > 1;
    const cfDry = 1 - .22 * crossfeed, cfWet = .28 * crossfeed;
    for (let i = 0; i < output[0].length; i++) {
      const first = input[0][i], second = (input[1] || input[0])[i];
      this.lines[0][this.cursor] = first;
      this.lines[1][this.cursor] = second;
      this.phase = (1 + this.phase + (1 - ratio) / span) % 1;
      this.blend += (Number(tuned) - this.blend) * .006;
      const other = (this.phase + .5) % 1;
      const weight = .5 - .5 * Math.cos(this.phase * 2 * Math.PI);
      this.energy += ((first * first + second * second) * .5 - this.energy) / (this.rate * .35);
      const target = normalize && this.energy > .00004 ? Math.max(.25, Math.min(2, .14 / Math.sqrt(this.energy))) : 1;
      this.gain += (target - this.gain) / (this.rate * .2);
      const drySamples = [0, 0];
      for (let channel = 0; channel < output.length; channel++) {
        const line = this.lines[channel];
        const shifted = this.sample(line, this.cursor - this.phase * span) * weight + this.sample(line, this.cursor - other * span) * (1 - weight);
        let value = (line[this.cursor] * (1 - this.blend) + shifted * this.blend) * this.gain;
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
      }
      if (useCrossfeed) {
        for (let channel = 0; channel < 2; channel++) {
          const opposite = this.lines[1 - channel][(this.cursor - this.cfDelay) & 8191];
          this.cfState[channel] += this.cfAlpha * (opposite - this.cfState[channel]);
          output[channel][i] = drySamples[channel] * cfDry + this.cfState[channel] * cfWet;
        }
      } else {
        for (let channel = 0; channel < output.length; channel++) output[channel][i] = drySamples[channel];
      }
      this.cursor = (this.cursor + 1) & 8191;
    }
    return true;
  }
}

globalThis.OnigiriDSPCore = OnigiriDSPCore;