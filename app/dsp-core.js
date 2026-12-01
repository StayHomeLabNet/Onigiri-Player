class OnigiriDSPCore {
  constructor(rate) {
    this.rate = rate;
    this.lines = [new Float32Array(8192),new Float32Array(8192)];
    this.cursor = 0;
    this.phase = 0;
    this.energy = 0;
    this.gain = 1;
    this.blend = 0;
  }
  sample(line, position) {
    const first = Math.floor(position);
    const fraction = position-first;
    return line[first & 8191]*(1-fraction) + line[(first+1) & 8191]*fraction;
  }
  process(input, output, ratio, normalize) {
    if (!input?.length || !output?.length) return true;
    const tuned = Math.abs(ratio-1) > .00001;
    const span = Math.min(4096,Math.round(this.rate*.044));
    for (let i=0;i<output[0].length;i++) {
      const first = input[0][i], second = (input[1] || input[0])[i];
      this.lines[0][this.cursor] = first;
      this.lines[1][this.cursor] = second;
      this.phase = (1 + this.phase + (1-ratio)/span) % 1;
      this.blend += (Number(tuned)-this.blend)*.006;
      const other = (this.phase+.5)%1;
      const weight = .5-.5*Math.cos(this.phase*2*Math.PI);
      this.energy += ((first*first+second*second)*.5 - this.energy) / (this.rate*.35);
      const target = normalize && this.energy > .00004 ? Math.max(.25,Math.min(2,.14/Math.sqrt(this.energy))) : 1;
      this.gain += (target-this.gain)/(this.rate*.2);
      for (let channel=0;channel<output.length;channel++) {
        const line = this.lines[channel];
        const shifted = this.sample(line,this.cursor-this.phase*span)*weight + this.sample(line,this.cursor-other*span)*(1-weight);
        output[channel][i] = (line[this.cursor]*(1-this.blend)+shifted*this.blend)*this.gain;
      }
      this.cursor = (this.cursor+1)&8191;
    }
    return true;
  }
}

globalThis.OnigiriDSPCore = OnigiriDSPCore;
