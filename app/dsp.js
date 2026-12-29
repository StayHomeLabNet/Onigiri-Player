import './dsp-core.js';

class OnigiriDSP extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      {name:'ratio',defaultValue:1,minValue:.5,maxValue:2.0,automationRate:'k-rate'},
      {name:'normalize',defaultValue:0,minValue:0,maxValue:1,automationRate:'k-rate'},
      {name:'exciter',defaultValue:0,minValue:0,maxValue:1,automationRate:'k-rate'},
      {name:'crossfeed',defaultValue:0,minValue:0,maxValue:1,automationRate:'k-rate'},
      {name:'crossfeedMode',defaultValue:1,minValue:0,maxValue:2,automationRate:'k-rate'},
      {name:'warmth',defaultValue:0,minValue:0,maxValue:1,automationRate:'k-rate'},
      {name:'lofi',defaultValue:0,minValue:0,maxValue:1,automationRate:'k-rate'},
      {name:'chorus',defaultValue:0,minValue:0,maxValue:1,automationRate:'k-rate'},
      {name:'autoPan',defaultValue:0,minValue:0,maxValue:1,automationRate:'k-rate'},
      {name:'phaseInvert',defaultValue:0,minValue:0,maxValue:1,automationRate:'k-rate'}
    ];
  }
  constructor(options) {
    super();
    this.engine = new OnigiriDSPCore(sampleRate, options?.processorOptions?.wasmBytes);
    this.extraConfig = {
      resamplerQuality:'standard',
      formantPreserve:false,
      truePeakLimiter:true,
      limiterCeiling:-0.2,
      harmonicTube:0,
      harmonicTape:0,
      oversampleHarmonics:2,
      declipper:0,
      crossfeedModel:'standard',
      crossfeedAngle:30,
      crossfeedCutoff:700
    };
    this.meterCounter = 0;
    this.port.onmessage = event => {
      const msg = event.data;
      if (!msg) return;
      if (msg.type === 'config' && msg.extra) {
        Object.assign(this.extraConfig, msg.extra);
      } else if (msg.type === 'resetMeters') {
        this.engine.resetMeters();
      }
    };
  }
  process(inputs, outputs, params) {
    const ok = this.engine.process(inputs[0],outputs[0],params.ratio[0],params.normalize[0],params.exciter[0],params.crossfeed[0],{
      crossfeedMode:params.crossfeedMode[0],
      warmth:params.warmth[0],
      lofi:params.lofi[0],
      chorus:params.chorus[0],
      autoPan:params.autoPan[0],
      phaseInvert:params.phaseInvert[0] >= .5,
      ...this.extraConfig
    });
    if (++this.meterCounter >= 16) {
      this.meterCounter = 0;
      this.port.postMessage({type:'meters',meters:this.engine.getMeters()});
    }
    return ok;
  }
}
registerProcessor('onigiri-dsp',OnigiriDSP);
