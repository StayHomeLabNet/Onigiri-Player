// Stereo phase-locked STFT pitch shifting. Each spectral peak and its
// surrounding bins move together, instead of crossfading two delay taps.
class OnigiriPitchShifter {
  constructor(rate) {
    this.size = 2 ** Math.ceil(Math.log2(Math.max(2048,rate*.042)));
    this.hop = this.size/8;
    this.half = this.size/2;
    this.rover = this.size-this.hop;
    this.frames = 0;
    this.window = Float64Array.from({length:this.size},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/this.size));
    this.reverse = new Uint32Array(this.size);
    const bits = Math.log2(this.size);
    for (let i=0;i<this.size;i++) { let x=i,y=0; for(let j=0;j<bits;j++){y=(y<<1)|(x&1);x>>=1;} this.reverse[i]=y; }
    this.cos = Float64Array.from({length:this.half},(_,i)=>Math.cos(2*Math.PI*i/this.size));
    this.sin = Float64Array.from({length:this.half},(_,i)=>Math.sin(2*Math.PI*i/this.size));
    this.channels = [0,1].map(()=>({input:new Float64Array(this.size),output:new Float64Array(this.hop),
      overlap:new Float64Array(this.size*2),real:new Float64Array(this.size),imag:new Float64Array(this.size),
      mag:new Float64Array(this.half+1),phase:new Float64Array(this.half+1),last:new Float64Array(this.half+1),omega:new Float64Array(this.half+1)}));
    this.power = new Float64Array(this.half+1);
    this.synth = new Float64Array(this.half+1);
    this.nextSynth = new Float64Array(this.half+1);
    this.peaks = new Int32Array(this.half+1);
    this.previous = new Int32Array(this.half+1);
    this.guides = new Uint8Array(this.half+1);
    this.previousGuides = new Uint8Array(this.half+1);
    this.peakCount = this.previousCount = 0;
    this.samples = new Float64Array(2);
  }
  wrap(value) { return value-2*Math.PI*Math.round(value/(2*Math.PI)); }
  reset() {
    this.rover=this.size-this.hop;this.frames=this.previousCount=0;
    for(const channel of this.channels){channel.input.fill(0);channel.output.fill(0);channel.overlap.fill(0);}
  }
  fft(real,imag,inverse = false) {
    const n=this.size;
    for(let i=0;i<n;i++){const j=this.reverse[i];if(j>i){const r=real[i],m=imag[i];real[i]=real[j];imag[i]=imag[j];real[j]=r;imag[j]=m;}}
    for(let width=2;width<=n;width*=2){
      const half=width/2,step=n/width;
      for(let start=0;start<n;start+=width)for(let k=0;k<half;k++){
        const c=this.cos[k*step],s=this.sin[k*step]*(inverse?1:-1),a=start+k,b=a+half;
        const r=real[b]*c-imag[b]*s,m=real[b]*s+imag[b]*c;
        real[b]=real[a]-r;imag[b]=imag[a]-m;real[a]+=r;imag[a]+=m;
      }
    }
    if(inverse)for(let i=0;i<n;i++){real[i]/=n;imag[i]/=n;}
  }
  frame(ratio) {
    const n=this.size,h=this.hop,bins=this.half,channels=this.channels;
    this.power.fill(0);
    for(const channel of channels){
      for(let i=0;i<n;i++){channel.real[i]=channel.input[i]*this.window[i];channel.imag[i]=0;}
      this.fft(channel.real,channel.imag);
      for(let k=0;k<=bins;k++){
        const phase=Math.atan2(channel.imag[k],channel.real[k]),expected=2*Math.PI*k*h/n;
        const mag=Math.hypot(channel.real[k],channel.imag[k]);
        channel.mag[k]=mag;channel.phase[k]=phase;
        channel.omega[k]=2*Math.PI*k/n+(this.frames ? this.wrap(phase-channel.last[k]-expected)/h : 0);
        channel.last[k]=phase;this.power[k]+=mag*mag;
      }
    }
    this.peakCount=0;
    for(let k=1;k<bins;k++)if(this.power[k]>1e-16 && this.power[k]>=this.power[k-1] && this.power[k]>this.power[k+1])this.peaks[this.peakCount++]=k;
    if(!this.peakCount)this.peaks[this.peakCount++]=0;
    let nearest=0;
    for(let p=0;p<this.peakCount;p++){
      const k=this.peaks[p];
      // Both peak lists are sorted: keep matching linear even for noise.
      while(nearest+1<this.previousCount && Math.abs(this.previous[nearest+1]-k)<Math.abs(this.previous[nearest]-k))nearest++;
      const match=this.previousCount && Math.abs(this.previous[nearest]-k)<3 ? nearest : -1;
      const guide=match>=0 ? this.previousGuides[match] : Number(channels[1].mag[k]>channels[0].mag[k]);
      this.guides[p]=guide;
      const left=channels[0].mag[k]**2,right=channels[1].mag[k]**2;
      const omega=(channels[0].omega[k]*left+channels[1].omega[k]*right)/(left+right || 1);
      this.nextSynth[p]=match>=0 ? this.wrap(this.synth[match]+omega*ratio*h) : channels[guide].phase[k];
    }
    for(const channel of channels){
      channel.real.fill(0);channel.imag.fill(0);
      let p=0;
      for(let k=0;k<=bins;k++){
        while(p+1<this.peakCount && k>(this.peaks[p]+this.peaks[p+1])/2)p++;
        const peak=this.peaks[p],target=k+Math.round(peak*(ratio-1));
        if(target<0||target>bins)continue;
        const phase=this.nextSynth[p]+this.wrap(channel.phase[k]-channels[this.guides[p]].phase[peak]);
        channel.real[target]+=channel.mag[k]*Math.cos(phase);
        if(target>0&&target<bins)channel.imag[target]+=channel.mag[k]*Math.sin(phase);
      }
      for(let k=1;k<bins;k++){channel.real[n-k]=channel.real[k];channel.imag[n-k]=-channel.imag[k];}
      this.fft(channel.real,channel.imag,true);
      for(let i=0;i<n;i++)channel.overlap[i]+=channel.real[i]*this.window[i]/3;
      for(let i=0;i<h;i++)channel.output[i]=channel.overlap[i];
      channel.overlap.copyWithin(0,h);channel.overlap.fill(0,n*2-h);
      channel.input.copyWithin(0,h);
    }
    for(let p=0;p<this.peakCount;p++){
      this.previous[p]=this.peaks[p];this.previousGuides[p]=this.guides[p];this.synth[p]=this.nextSynth[p];
    }
    this.previousCount=this.peakCount;this.frames++;
  }
  process(left,right,ratio) {
    const offset=this.rover-(this.size-this.hop);
    this.samples[0]=this.channels[0].output[offset];this.samples[1]=this.channels[1].output[offset];
    this.channels[0].input[this.rover]=left;this.channels[1].input[this.rover]=right;
    if(++this.rover===this.size){this.frame(ratio);this.rover=this.size-this.hop;}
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
