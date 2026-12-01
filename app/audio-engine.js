// The same DSP core runs in a worklet on secure origins and in the browser
// audio callback on LAN HTTP, where AudioWorklet is unavailable.
async function createAudioEffects(media, {allowLegacy = false} = {}) {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) throw Error('Web Audio unavailable');
  const context = new Context();
  context.resume().catch(() => {});
  let processor;
  let ratio = 1, normalize = false;
  try {
    if (context.audioWorklet) {
      await context.audioWorklet.addModule('dsp.js');
      processor = new AudioWorkletNode(context,'onigiri-dsp',{outputChannelCount:[2]});
    } else if (allowLegacy && context.createScriptProcessor) {
      processor = context.createScriptProcessor(1024,2,2);
      const dsp = new OnigiriDSPCore(context.sampleRate);
      processor.onaudioprocess = event => {
        dsp.process([event.inputBuffer.getChannelData(0),event.inputBuffer.getChannelData(1)],
          [event.outputBuffer.getChannelData(0),event.outputBuffer.getChannelData(1)],ratio,normalize);
      };
    } else throw Error('Audio worklet unavailable');
    const source = context.createMediaElementSource(media), input = context.createGain();
    const eq = ['lowshelf','peaking','highshelf'].map((type,index) => {
      const node = context.createBiquadFilter();
      node.type = type;
      node.frequency.value = [120,1000,6500][index];
      return node;
    });
    const fade = context.createGain(), volume = context.createGain(), mix = context.createGain();
    const offset = context.createDelay(3), limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -3;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = .003;
    source.connect(input).connect(processor).connect(eq[0]).connect(eq[1]).connect(eq[2]).connect(offset)
      .connect(fade).connect(volume).connect(mix).connect(limiter).connect(context.destination);
    media.volume = 1;
    let ambient;
    function setAmbience(mode, level, transition = .07) {
      const now = context.currentTime;
      if (ambient?.mode === mode) {
        ambient.gain.gain.setTargetAtTime(level*.55,now,.05);
        return;
      }
      if (ambient) {
        ambient.gain.gain.setTargetAtTime(0,now,transition);
        ambient.node.stop(now + transition*6);
        ambient = null;
      }
      if (mode === 'off') return;
      const buffer = context.createBuffer(1,context.sampleRate*4,context.sampleRate);
      const samples = buffer.getChannelData(0);
      for (let i=0;i<samples.length;i++) samples[i] = Math.random()*2-1;
      const node = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain();
      node.buffer = buffer;
      node.loop = true;
      filter.type = mode === 'rain' ? 'highpass' : 'lowpass';
      filter.frequency.value = mode === 'rain' ? 410 : 170;
      gain.gain.value = 0;
      node.connect(filter).connect(gain).connect(mix);
      gain.gain.setTargetAtTime(level*.55,now,.06);
      node.start();
      ambient = {node,gain,mode};
    }
    return {
      context,input,eq,fade,volume,mix,offset,setAmbience,
      setPitch(cents, adjustment) {
        ratio = 2**(cents/1200);
        normalize = adjustment;
        processor.parameters?.get('ratio').setValueAtTime(ratio,context.currentTime);
        processor.parameters?.get('normalize').setValueAtTime(Number(normalize),context.currentTime);
      }
    };
  } catch (error) {
    await context.close();
    throw error;
  }
}
