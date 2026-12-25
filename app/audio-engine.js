function createSoundProcessor(context) {
  const EQ = OnigiriSound;
  const input = context.createGain(), output = context.createGain(), trim = context.createGain();
  let chain = input.connect(trim);
  const filters = EQ.frequencies.map(freq => {
    const filter = context.createBiquadFilter();
    filter.type = 'peaking';
    filter.Q.value = EQ.q;
    filter.frequency.value = EQ.bandFrequency(freq,context.sampleRate);
    chain = chain.connect(filter);
    return filter;
  });
  function switchable(stage) {
    const dry = context.createGain(), wet = context.createGain(), sum = context.createGain();
    wet.gain.value = 0;
    chain.connect(dry).connect(sum);
    chain.connect(stage).connect(wet).connect(sum);
    chain = sum;
    return (enabled,time) => {
      dry.gain.setTargetAtTime(enabled ? 0 : 1,time,.015);
      wet.gain.setTargetAtTime(enabled ? 1 : 0,time,.015);
    };
  }
  const low = context.createBiquadFilter(), high = context.createBiquadFilter();
  low.type = 'highpass'; high.type = 'lowpass';
  low.Q.value = high.Q.value = -3.01;
  low.frequency.value = 60;
  high.frequency.value = Math.min(12000,context.sampleRate*.48);
  const useLow = switchable(low), useHigh = switchable(high);
  const comp = context.createDynamicsCompressor();
  comp.attack.value = .012;
  comp.release.value = .16;
  comp.knee.value = 14;
  const useComp = switchable(comp);
  const split = context.createChannelSplitter(2), merge = context.createChannelMerger(2);
  chain.connect(split);
  const matrix = [];
  for (let source=0; source<2; source++) for (let target=0; target<2; target++) {
    const gain = context.createGain();
    gain.gain.value = Number(source === target);
    split.connect(gain,source,0);
    gain.connect(merge,0,target);
    matrix.push(gain);
  }
  const dryRoom = context.createGain(), wetRoom = context.createGain();
  wetRoom.gain.value = 0;
  merge.connect(dryRoom).connect(output);
  wetRoom.connect(output);
  let room, impulse, last;
  function buildRoom() {
    if (!impulse) {
      const length = Math.floor(context.sampleRate*.72);
      impulse = context.createBuffer(2,length,context.sampleRate);
      for (let channel=0;channel<2;channel++) {
        const samples = impulse.getChannelData(channel);
        const initial = Math.floor(context.sampleRate*(.015+channel*.006));
        for (let i=initial;i<length;i++) samples[i] = (Math.random()*2-1)*(1-i/length)**3;
        samples[initial] = .8;
      }
    }
    room = context.createConvolver();
    room.buffer = impulse;
    merge.connect(room).connect(wetRoom);
  }
  return {
    input,output,
    set(settings) {
      if (last === settings) return;
      last = settings;
      const current = settings.enabled && !settings.pureDirect ? settings : EQ.settings();
      const gains = EQ.bandValues(current), time = context.currentTime;
      const damp = (param,value) => param.setTargetAtTime(value,time,.022);
      filters.forEach((filter,index) => damp(filter.gain,gains[index]));
      damp(trim.gain,EQ.headroom(gains,current.width,context.sampleRate));
      if (current.lowCut) damp(low.frequency,current.lowCut);
      if (current.highCut) damp(high.frequency,Math.min(current.highCut,context.sampleRate*.48));
      useLow(Boolean(current.lowCut),time);
      useHigh(Boolean(current.highCut),time);
      const density = current.compressor/100;
      damp(comp.threshold,-14-16*density);
      damp(comp.ratio,1+5*density);
      useComp(density > 0,time);
      const width = current.width/100;
      matrix.forEach((gain,index) => damp(gain.gain,(1+(index === 0 || index === 3 ? width : -width))/2));
      const reverb = current.reverb/100;
      if (reverb && !room) buildRoom();
      damp(dryRoom.gain,1-reverb*.6);
      damp(wetRoom.gain,reverb);
    },
    clearReverb() {
      if (!room) return;
      merge.disconnect(room);
      room.disconnect();
      room = undefined;
      if (last?.enabled && last.reverb) buildRoom();
    }
  };
}

// The same DSP core runs in a worklet on secure origins and in the browser
// audio callback on LAN HTTP, where AudioWorklet is unavailable.
async function createAudioEffects(media, {allowLegacy = false, sampleRate} = {}) {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) throw Error('Web Audio unavailable');
  let context;
  if (sampleRate) {
    try { context = new Context({sampleRate,latencyHint:'playback'}); } catch {}
  }
  if (!context) context = new Context({latencyHint:'playback'});
  context.resume().catch(() => {});
  let processor;
  let ratio = 1, normalize = false, exciter = 0, crossfeed = 0, pureDirect = false, delayActive = false, brainwaveActive = false, lastSettings = OnigiriSound.settings();
  try {
    if (context.audioWorklet) {
      const [wasmBytes] = await Promise.all([
        fetch('vendor/signalsmith-stretch.wasm').then(r => r.ok ? r.arrayBuffer() : null).catch(() => null),
        context.audioWorklet.addModule('dsp.js')
      ]);
      processor = new AudioWorkletNode(context,'onigiri-dsp',{outputChannelCount:[2],processorOptions:{wasmBytes}});
    } else if (allowLegacy && context.createScriptProcessor) {
      const wasmBytes = await fetch('vendor/signalsmith-stretch.wasm').then(r => r.ok ? r.arrayBuffer() : null).catch(() => null);
      processor = context.createScriptProcessor(4096,2,2);
      const dsp = new OnigiriDSPCore(context.sampleRate,wasmBytes);
      const inChans = [null,null], outChans = [null,null];
      processor.onaudioprocess = event => {
        inChans[0] = event.inputBuffer.getChannelData(0);
        inChans[1] = event.inputBuffer.getChannelData(1);
        outChans[0] = event.outputBuffer.getChannelData(0);
        outChans[1] = event.outputBuffer.getChannelData(1);
        dsp.process(inChans,outChans,ratio,normalize,exciter,crossfeed);
      };
    } else throw Error('Audio worklet unavailable');
    const source = context.createMediaElementSource(media), input = context.createGain();
    const replayGain = context.createGain();
    const tone = createSoundProcessor(context);
    const fade = context.createGain(), volume = context.createGain(), mix = context.createGain();
    const analyser = context.createAnalyser(), signalAnalyser = context.createAnalyser();
    analyser.fftSize = 512; analyser.smoothingTimeConstant = .78;
    analyser.minDecibels = -90; analyser.maxDecibels = -10;
    signalAnalyser.fftSize = 256;
    const offset = context.createDelay(3), limiter = context.createDynamicsCompressor();
    const directIn = context.createGain(), dspOut = context.createGain();
    const directOut = context.createGain(), limitedOut = context.createGain();
    const master = context.createGain(), brainwaveBus = context.createGain();
    directIn.gain.value = 1; directOut.gain.value = 1;
    dspOut.gain.value = 0; limitedOut.gain.value = 0;
    limiter.threshold.value = -.2;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = .001;
    limiter.release.value = .08;
    source.connect(input);
    input.connect(processor).connect(tone.input);
    tone.output.connect(offset).connect(dspOut).connect(fade);
    input.connect(directIn).connect(fade);
    fade.connect(signalAnalyser);
    fade.connect(replayGain).connect(volume).connect(mix);
    mix.connect(analyser);
    mix.connect(master);
    brainwaveBus.connect(analyser);
    brainwaveBus.connect(master);
    master.connect(limiter).connect(limitedOut).connect(context.destination);
    master.connect(directOut).connect(context.destination);
    const ambience = new Map();
    function startAmbience(mode) {
      const buffer = context.createBuffer(1,context.sampleRate*(mode === 'fire' || mode === 'ocean' || mode === 'stream' ? 9 : 4),context.sampleRate);
      const samples = buffer.getChannelData(0);
      let crackle = 0, drift = 0, brown = 0;
      for (let i=0;i<samples.length;i++) {
        const noise = Math.random()*2-1;
        if (mode === 'fire') {
          if (Math.random() < 16/context.sampleRate) crackle = Math.random()*.85;
          crackle *= .991;
          drift = .984*drift + .016*noise;
          samples[i] = noise*(.08+crackle) + drift*.48;
        } else if (mode === 'brown' || mode === 'ocean' || mode === 'stream') {
          brown = (brown + .02*noise)/1.02;
          const ripple = mode === 'stream' ? Math.sin(i / context.sampleRate * 2.7) * .08 : 0;
          samples[i] = Math.max(-1,Math.min(1,brown*3.5 + ripple));
        } else if (mode === 'pink') {
          brown = .985*brown + .015*noise;
          samples[i] = Math.max(-1,Math.min(1,(brown*.75 + noise*.22)));
        } else if (mode === 'forest') {
          brown = .995*brown + .005*noise;
          samples[i] = noise*.18 + brown*2.2;
        } else if (mode === 'fan') {
          brown = .92*brown + .08*noise;
          samples[i] = brown*1.8;
        } else samples[i] = noise;
      }
      const node = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain();
      node.buffer = buffer;
      node.loop = true;
      filter.type = mode === 'rain' || mode === 'stream' || mode === 'white' ? 'highpass' : 'lowpass';
      filter.frequency.value = {rain:410,fire:1450,wind:170,ocean:480,brown:320,pink:900,forest:1200,stream:1800,fan:260,white:20}[mode];
      gain.gain.value = 0;
      let lfo, lfoGain;
      if (mode === 'ocean') {
        lfo = context.createOscillator();
        lfoGain = context.createGain();
        lfo.frequency.value = .11;
        lfoGain.gain.value = 320;
        lfo.connect(lfoGain).connect(filter.frequency);
        lfo.start();
      }
      node.connect(filter).connect(gain).connect(mix);
      node.onended = () => { try { lfo?.stop(); } catch {} lfo?.disconnect(); lfoGain?.disconnect(); node.disconnect(); filter.disconnect(); gain.disconnect(); };
      node.start();
      const entry = {node,gain};
      ambience.set(mode,entry);
      return entry;
    }
    function setAmbienceMix(levels, transition = .07) {
      const now = context.currentTime;
      for (const mode of ['rain','fire','wind','ocean','brown','pink','forest','stream','fan','white']) {
        const level = Math.min(1,Math.max(0,Number(levels[mode]) || 0));
        let entry = ambience.get(mode);
        if (level && !entry) entry = startAmbience(mode);
        if (!entry || entry.level === level) continue;
        entry.level = level;
        entry.gain.gain.setTargetAtTime(level*.55,now,transition);
        if (!level) {
          ambience.delete(mode);
          entry.node.stop(now+transition*6);
        }
      }
      syncRouting();
    }
    function setAmbience(mode, level, transition) {
      setAmbienceMix({[mode]:level},transition);
    }
    let replayGainDb = 0;
    function syncRouting() {
      const now = context.currentTime;
      const dspNeeded = Math.abs(ratio - 1) > .00001 || normalize || OnigiriSound.active(lastSettings) || delayActive;
      const bypassDsp = !dspNeeded;
      const needsLimiter = !pureDirect && (dspNeeded || Math.abs(replayGainDb) > .01 || ambience.size > 0 || brainwaveActive);
      directIn.gain.setTargetAtTime(bypassDsp ? 1 : 0,now,.015);
      dspOut.gain.setTargetAtTime(bypassDsp ? 0 : 1,now,.015);
      directOut.gain.setTargetAtTime(needsLimiter ? 0 : 1,now,.015);
      limitedOut.gain.setTargetAtTime(needsLimiter ? 1 : 0,now,.015);
      const activeExciter = pureDirect ? 0 : exciter;
      const activeCrossfeed = pureDirect ? 0 : crossfeed;
      processor.parameters?.get('exciter')?.setValueAtTime(activeExciter,now);
      processor.parameters?.get('crossfeed')?.setValueAtTime(activeCrossfeed,now);
    }
    return {
      context,input,fade,volume,mix,brainwaveBus,offset,analyser,signalAnalyser,setAmbience,setAmbienceMix,clearReverb:tone.clearReverb,
      setSound(settings) {
        lastSettings = OnigiriSound.settings(settings);
        pureDirect = lastSettings.pureDirect;
        exciter = lastSettings.enabled && !pureDirect ? lastSettings.exciter / 100 : 0;
        crossfeed = lastSettings.enabled && !pureDirect ? lastSettings.crossfeed / 100 : 0;
        tone.set(settings);
        syncRouting();
      },
      setDelay(active) {
        delayActive = Boolean(active);
        syncRouting();
      },
      setBrainwaveActive(active) {
        brainwaveActive = Boolean(active);
        syncRouting();
      },
      setPitch(cents, adjustment) {
        ratio = 2**(cents/1200);
        normalize = adjustment;
        processor.parameters?.get('ratio').setValueAtTime(ratio,context.currentTime);
        processor.parameters?.get('normalize').setValueAtTime(Number(normalize),context.currentTime);
        syncRouting();
      },
      setReplayGain(db = 0) {
        const clamped = Number.isFinite(db) ? Math.max(-18,Math.min(12,db)) : 0;
        replayGainDb = clamped;
        const linear = Math.pow(10,clamped / 20);
        replayGain.gain.setTargetAtTime(linear,context.currentTime,.025);
        syncRouting();
      }
    };
  } catch (error) {
    await context.close();
    throw error;
  }
}
