import './dsp-core.js';

class OnigiriDSP extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      {name:'ratio',defaultValue:1,minValue:.9,maxValue:1.1,automationRate:'k-rate'},
      {name:'normalize',defaultValue:0,minValue:0,maxValue:1,automationRate:'k-rate'},
      {name:'exciter',defaultValue:0,minValue:0,maxValue:1,automationRate:'k-rate'},
      {name:'crossfeed',defaultValue:0,minValue:0,maxValue:1,automationRate:'k-rate'}
    ];
  }
  constructor(options) {
    super();
    this.engine = new OnigiriDSPCore(sampleRate, options?.processorOptions?.wasmBytes);
  }
  process(inputs, outputs, params) {
    return this.engine.process(inputs[0],outputs[0],params.ratio[0],params.normalize[0],params.exciter[0],params.crossfeed[0]);
  }
}
registerProcessor('onigiri-dsp',OnigiriDSP);