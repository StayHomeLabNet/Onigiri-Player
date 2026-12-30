function generateBuiltinIR(context, presetId) {
  const rate = context.sampleRate;
  const cfgs = {
    mastering_studio: {secs:0.45, decay:4.2, er:6, tilt:0.75, wet:0.55},
    concert_hall:     {secs:1.95, decay:2.2, er:12, tilt:0.55, wet:0.72},
    nearfield_desk:   {secs:0.22, decay:5.0, er:4, tilt:0.85, wet:0.50},
    vintage_tube:     {secs:0.12, decay:6.0, er:2, tilt:0.40, wet:0.65, sat:0.35},
    tape_room:        {secs:0.32, decay:4.8, er:5, tilt:0.35, wet:0.60, sat:0.25}
  };
  const cfg = cfgs[presetId];
  if (!cfg) return null;
  const len = Math.max(64, Math.floor(rate * cfg.secs));
  const buf = context.createBuffer(2, len, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    data[0] = 0.85;
    let lp = 0;
    const alpha = cfg.tilt;
    // Early discrete reflections
    for (let e = 1; e <= cfg.er; e++) {
      const idx = Math.min(len - 1, Math.floor(rate * (0.004 + e * 0.006 + ch * 0.0017)));
      data[idx] += (0.35 / Math.sqrt(e)) * (e % 2 === 0 ? 1 : -0.85);
    }
    // Diffuse tail
    for (let i = 1; i < len; i++) {
      const env = Math.pow(1 - i / len, cfg.decay);
      const n = (Math.random() * 2 - 1) * env * cfg.wet * 0.25;
      lp += alpha * (n - lp);
      let s = lp;
      if (cfg.sat && i < 64) s = Math.tanh(s * (1 + cfg.sat * 2));
      data[i] += s;
    }
  }
  return buf;
}

function buildLinearPhaseKernel(context, bands, preampDb = 0) {
  const N = 512;
  const half = N / 2;
  const rate = context.sampleRate;
  const freqs = [];
  for (let k = 0; k <= half; k++) freqs.push((k / N) * rate);
  const dbVals = OnigiriSound.peqResponseAt(freqs, bands, rate);
  const re = new Float64Array(N);
  const preampLin = 10 ** ((preampDb || 0) / 20);
  // Real symmetric magnitude -> zero-phase (centered at half) causal FIR via inverse DFT + Hann window
  for (let n = 0; n < N; n++) {
    const m = n - half;
    let sum = 0;
    for (let k = 0; k <= half; k++) {
      const mag = (10 ** (dbVals[k] / 20)) * preampLin;
      const weight = (k === 0 || k === half) ? 1 : 2;
      sum += weight * mag * Math.cos((2 * Math.PI * k * m) / N);
    }
    const win = 0.5 * (1 - Math.cos((2 * Math.PI * n) / (N - 1)));
    re[n] = (sum / N) * win;
  }
  const buf = context.createBuffer(2, N, rate);
  buf.getChannelData(0).set(re);
  buf.getChannelData(1).set(re);
  return buf;
}

function createSoundProcessor(context) {
  const EQ = OnigiriSound;
  const input = context.createGain(), output = context.createGain(), trim = context.createGain();
  let chain = input.connect(trim);

  // 10-band Graphic EQ
  const filters = EQ.frequencies.map(freq => {
    const filter = context.createBiquadFilter();
    filter.type = 'peaking';
    filter.Q.value = EQ.q;
    filter.frequency.value = EQ.bandFrequency(freq,context.sampleRate);
    chain = chain.connect(filter);
    return filter;
  });

  // Parametric EQ (16-band Stereo/Mid/Side/Left/Right) + Linear Phase FIR option
  const MAX_PEQ = 16;
  const peqStereo = [], peqMid = [], peqSide = [], peqLeft = [], peqRight = [];
  const makeBiquad = () => {
    const b = context.createBiquadFilter();
    b.type = 'peaking'; b.frequency.value = 1000; b.gain.value = 0; b.Q.value = 1.41;
    return b;
  };
  const peqDry = context.createGain(), peqWet = context.createGain(), peqSum = context.createGain();
  const peqPreampGain = context.createGain();
  peqWet.gain.value = 0;
  chain.connect(peqDry).connect(peqSum);

  // Stereo PEQ chain
  let sChain = chain.connect(peqPreampGain);
  for (let i = 0; i < MAX_PEQ; i++) { const b = makeBiquad(); peqStereo.push(b); sChain = sChain.connect(b); }

  // L/R split for independent L/R and M/S PEQ
  const peqSplit = context.createChannelSplitter(2), peqMerge = context.createChannelMerger(2);
  sChain.connect(peqSplit);
  let lChain = context.createGain(), rChain = context.createGain();
  peqSplit.connect(lChain, 0); peqSplit.connect(rChain, 1);
  for (let i = 0; i < MAX_PEQ; i++) {
    const bL = makeBiquad(), bR = makeBiquad();
    peqLeft.push(bL); peqRight.push(bR);
    lChain = lChain.connect(bL); rChain = rChain.connect(bR);
  }

  // Mid/Side encode -> Mid & Side PEQ -> Mid/Side decode
  const msMidIn = context.createGain(), msSideIn = context.createGain();
  const msInvR = context.createGain(); msInvR.gain.value = -1;
  msMidIn.gain.value = 0.5; msSideIn.gain.value = 0.5;
  lChain.connect(msMidIn); rChain.connect(msMidIn);
  lChain.connect(msSideIn); rChain.connect(msInvR).connect(msSideIn);
  let mChain = msMidIn, sideChain = msSideIn;
  for (let i = 0; i < MAX_PEQ; i++) {
    const bM = makeBiquad(), bS = makeBiquad();
    peqMid.push(bM); peqSide.push(bS);
    mChain = mChain.connect(bM); sideChain = sideChain.connect(bS);
  }
  const msOutL = context.createGain(), msOutR = context.createGain(), msNegSide = context.createGain();
  msNegSide.gain.value = -1;
  mChain.connect(msOutL); sideChain.connect(msOutL);
  mChain.connect(msOutR); sideChain.connect(msNegSide).connect(msOutR);
  msOutL.connect(peqMerge, 0, 0);
  msOutR.connect(peqMerge, 0, 1);

  // Linear Phase FIR Convolver branch
  const peqFirDry = context.createGain(), peqFirWet = context.createGain();
  peqFirWet.gain.value = 0;
  let peqConvolver = context.createConvolver();
  peqConvolver.normalize = false;
  peqMerge.connect(peqFirDry).connect(peqWet);
  chain.connect(peqConvolver).connect(peqFirWet).connect(peqWet);
  peqWet.connect(peqSum);
  chain = peqSum;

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
  const radioHp = context.createBiquadFilter(), radioLp = context.createBiquadFilter();
  radioHp.type = 'highpass'; radioHp.frequency.value = 300; radioHp.Q.value = .707;
  radioLp.type = 'lowpass'; radioLp.frequency.value = Math.min(3400,context.sampleRate*.45); radioLp.Q.value = .707;
  radioHp.connect(radioLp);
  const useRadio = (() => {
    const dry = context.createGain(), wet = context.createGain(), sum = context.createGain();
    wet.gain.value = 0;
    chain.connect(dry).connect(sum);
    chain.connect(radioHp);
    radioLp.connect(wet).connect(sum);
    chain = sum;
    return (enabled,time) => {
      dry.gain.setTargetAtTime(enabled ? 0 : 1,time,.015);
      wet.gain.setTargetAtTime(enabled ? 1 : 0,time,.015);
    };
  })();
  const bassFilter = context.createBiquadFilter();
  bassFilter.type = 'lowshelf'; bassFilter.frequency.value = 85;
  const mudFilter = context.createBiquadFilter();
  mudFilter.type = 'peaking'; mudFilter.frequency.value = 260; mudFilter.Q.value = .9;
  const voiceFilter = context.createBiquadFilter();
  voiceFilter.type = 'peaking'; voiceFilter.frequency.value = 2400; voiceFilter.Q.value = 1.1;
  const deEsserFilter = context.createBiquadFilter();
  deEsserFilter.type = 'peaking'; deEsserFilter.frequency.value = Math.min(6500,context.sampleRate*.45); deEsserFilter.Q.value = 1.8;
  const smoothFilter = context.createBiquadFilter();
  smoothFilter.type = 'highshelf'; smoothFilter.frequency.value = Math.min(5500,context.sampleRate*.45);
  const loudLow = context.createBiquadFilter(), loudHigh = context.createBiquadFilter();
  loudLow.type = 'lowshelf'; loudLow.frequency.value = 90;
  loudHigh.type = 'highshelf'; loudHigh.frequency.value = Math.min(9000,context.sampleRate*.46);
  const dynLoudLow = context.createBiquadFilter(), dynLoudHigh = context.createBiquadFilter();
  dynLoudLow.type = 'lowshelf'; dynLoudLow.frequency.value = 85;
  dynLoudHigh.type = 'highshelf'; dynLoudHigh.frequency.value = Math.min(9000,context.sampleRate*.46);
  chain = chain.connect(bassFilter).connect(mudFilter).connect(voiceFilter).connect(deEsserFilter).connect(smoothFilter).connect(loudLow).connect(loudHigh).connect(dynLoudLow).connect(dynLoudHigh);

  const comp = context.createDynamicsCompressor();
  comp.attack.value = .012;
  comp.release.value = .16;
  comp.knee.value = 14;
  const compDry = context.createGain(), compWet = context.createGain(), compSum = context.createGain();
  compWet.gain.value = 0;
  chain.connect(compDry).connect(compSum);
  chain.connect(comp).connect(compWet).connect(compSum);
  chain = compSum;
  const useComp = (enabled, time, mix = 1) => {
    const w = enabled ? Math.max(0, Math.min(1, mix)) : 0;
    compDry.gain.setTargetAtTime(1 - w, time, .015);
    compWet.gain.setTargetAtTime(w, time, .015);
  };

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

  // Personal Hearing Calibration (6-band Left & Right audiogram compensation)
  const hearSplit = context.createChannelSplitter(2), hearMerge = context.createChannelMerger(2);
  merge.connect(hearSplit);
  let hChainL = context.createGain(), hChainR = context.createGain();
  hearSplit.connect(hChainL, 0); hearSplit.connect(hChainR, 1);
  const hearLeftFilters = EQ.hearingFreqs.map(freq => {
    const f = context.createBiquadFilter(); f.type = 'peaking'; f.frequency.value = freq; f.Q.value = 1.6; f.gain.value = 0;
    hChainL = hChainL.connect(f); return f;
  });
  const hearRightFilters = EQ.hearingFreqs.map(freq => {
    const f = context.createBiquadFilter(); f.type = 'peaking'; f.frequency.value = freq; f.Q.value = 1.6; f.gain.value = 0;
    hChainR = hChainR.connect(f); return f;
  });
  hChainL.connect(hearMerge, 0, 0);
  hChainR.connect(hearMerge, 0, 1);

  const panner = typeof context.createStereoPanner === 'function' ? context.createStereoPanner() : null;
  const alignSplit = context.createChannelSplitter(2), alignMerge = context.createChannelMerger(2);
  const alignDelayL = context.createDelay(0.02), alignDelayR = context.createDelay(0.02);
  const alignPhaseR = context.createGain();
  (panner ? hearMerge.connect(panner) : hearMerge).connect(alignSplit);
  alignSplit.connect(alignDelayL, 0).connect(alignMerge, 0, 0);
  alignSplit.connect(alignDelayR, 1).connect(alignPhaseR).connect(alignMerge, 0, 1);
  const postMatrix = alignMerge;

  // Virtual Listening Room (HRTF speaker simulation)
  const vRoomSplit = context.createChannelSplitter(2), vRoomMerge = context.createChannelMerger(2);
  const vRoomDelayL = context.createDelay(.05), vRoomDelayR = context.createDelay(.05);
  const vRoomFilterL = context.createBiquadFilter(), vRoomFilterR = context.createBiquadFilter();
  vRoomFilterL.type = vRoomFilterR.type = 'lowpass';
  vRoomFilterL.frequency.value = vRoomFilterR.frequency.value = 3200;
  const vRoomDry = context.createGain(), vRoomWet = context.createGain(), vRoomOut = context.createGain();
  vRoomWet.gain.value = 0;
  postMatrix.connect(vRoomDry).connect(vRoomOut);
  postMatrix.connect(vRoomSplit);
  vRoomSplit.connect(vRoomDelayL, 1).connect(vRoomFilterL).connect(vRoomMerge, 0, 0);
  vRoomSplit.connect(vRoomDelayR, 0).connect(vRoomFilterR).connect(vRoomMerge, 0, 1);
  vRoomMerge.connect(vRoomWet).connect(vRoomOut);

  // Early Reflections
  const earlySplit = context.createChannelSplitter(2), earlyMerge = context.createChannelMerger(2);
  const earlyDelayL = context.createDelay(.1), earlyDelayR = context.createDelay(.1);
  earlyDelayL.delayTime.value = .014; earlyDelayR.delayTime.value = .023;
  const wetEarly = context.createGain(); wetEarly.gain.value = 0;
  vRoomOut.connect(earlySplit);
  earlySplit.connect(earlyDelayL,0).connect(earlyMerge,0,0);
  earlySplit.connect(earlyDelayR,1).connect(earlyMerge,0,1);
  earlyMerge.connect(wetEarly).connect(output);

  // Built-in Room/Hall/Ambient Convolver + Custom IR Convolver
  const dryRoom = context.createGain(), wetRoom = context.createGain();
  wetRoom.gain.value = 0;
  vRoomOut.connect(dryRoom).connect(output);
  wetRoom.connect(output);

  const irPreDelayNode = context.createDelay(.2);
  const wetCustomIR = context.createGain(); wetCustomIR.gain.value = 0;
  let customIRNode = null, customIRBuffer = null;
  vRoomOut.connect(irPreDelayNode);
  wetCustomIR.connect(output);

  let room, impulses = {}, currentReverbType = 'room', last, lastFirKey = '', lastBuiltinIr = 'off', builtinIrCache = {}, mainVol = 0.75;
  function buildRoom(type = 'room') {
    if (!impulses[type]) {
      const secs = type === 'ambient' ? 2.8 : type === 'hall' ? 1.65 : .72;
      const decay = type === 'ambient' ? 2.1 : type === 'hall' ? 2.5 : 3;
      const length = Math.floor(context.sampleRate*secs);
      const buf = context.createBuffer(2,length,context.sampleRate);
      for (let channel=0;channel<2;channel++) {
        const samples = buf.getChannelData(channel);
        const initial = Math.floor(context.sampleRate*((type === 'ambient' ? .025 : .015)+channel*.006));
        for (let i=initial;i<length;i++) samples[i] = (Math.random()*2-1)*(1-i/length)**decay;
        samples[initial] = type === 'ambient' ? .65 : .8;
      }
      impulses[type] = buf;
    }
    if (room) { try { vRoomOut.disconnect(room); } catch {} room.disconnect(); }
    room = context.createConvolver();
    room.buffer = impulses[type];
    currentReverbType = type;
    vRoomOut.connect(room).connect(wetRoom);
  }
  function updateDynamicLoudness() {
    const current = last && last.enabled && !last.pureDirect ? last : null;
    const time = context.currentTime;
    if (!current || !current.dynamicLoudness) {
      dynLoudLow.gain.setTargetAtTime(0, time, .03);
      dynLoudHigh.gain.setTargetAtTime(0, time, .03);
      return;
    }
    const {lowDb, highDb} = EQ.iso226Offset(mainVol);
    dynLoudLow.gain.setTargetAtTime(lowDb, time, .03);
    dynLoudHigh.gain.setTargetAtTime(highDb, time, .03);
  }
  return {
    input,output,
    setMainVolume(v) {
      mainVol = Math.max(0, Math.min(1, Number(v) || 0));
      updateDynamicLoudness();
    },
    setCustomIR(audioBuffer) {
      customIRBuffer = audioBuffer || null;
      if (customIRNode) {
        try { irPreDelayNode.disconnect(customIRNode); } catch {}
        try { customIRNode.disconnect(); } catch {}
        customIRNode = null;
      }
      if (customIRBuffer) {
        customIRNode = context.createConvolver();
        customIRNode.buffer = customIRBuffer;
        irPreDelayNode.connect(customIRNode).connect(wetCustomIR);
      }
      if (last) {
        const current = last.enabled && !last.pureDirect ? last : EQ.settings();
        const irActive = Boolean(current.irEnabled && customIRBuffer);
        const mix = irActive ? (current.irMix / 100) : 0;
        wetCustomIR.gain.setTargetAtTime(mix, context.currentTime, .02);
      }
    },
    set(settings) {
      if (last === settings) return;
      last = settings;
      const current = settings.enabled && !settings.pureDirect ? settings : EQ.settings();
      const gains = EQ.bandValues(current), time = context.currentTime;
      const damp = (param,value) => param.setTargetAtTime(value,time,.022);
      filters.forEach((filter,index) => damp(filter.gain,gains[index]));

      // Parametric EQ update
      const peqActive = Boolean(current.peqEnabled && current.peqBands?.length);
      damp(peqDry.gain, peqActive ? 0 : 1);
      damp(peqWet.gain, peqActive ? 1 : 0);
      if (peqActive) {
        const useFir = Boolean(current.peqLinearPhase);
        damp(peqFirDry.gain, useFir ? 0 : 1);
        damp(peqFirWet.gain, useFir ? 1 : 0);
        if (useFir) {
          const firKey = JSON.stringify({b:current.peqBands, p:current.peqPreamp});
          if (firKey !== lastFirKey) {
            lastFirKey = firKey;
            peqConvolver.buffer = buildLinearPhaseKernel(context, current.peqBands, current.peqPreamp);
          }
        } else {
          damp(peqPreampGain.gain, 10 ** ((current.peqPreamp || 0) / 20));
          const chMap = {stereo:[], mid:[], side:[], left:[], right:[]};
          for (const b of current.peqBands) {
            if (b && b.enabled !== false && chMap[b.channel]) chMap[b.channel].push(b);
          }
          const applyList = (nodes, list) => {
            for (let i = 0; i < MAX_PEQ; i++) {
              const node = nodes[i], b = list[i];
              if (b) {
                node.type = b.type;
                damp(node.frequency, Math.min(b.freq, context.sampleRate * 0.48));
                damp(node.gain, b.gain);
                damp(node.Q, b.q);
              } else {
                node.type = 'peaking';
                damp(node.gain, 0);
              }
            }
          };
          applyList(peqStereo, chMap.stereo);
          applyList(peqMid, chMap.mid);
          applyList(peqSide, chMap.side);
          applyList(peqLeft, chMap.left);
          applyList(peqRight, chMap.right);
        }
      }

      const extraBoostDb = (current.bassBoost / 100) * 9 + (current.clearVoice / 100) * 7 + (current.loudness / 100) * 5;
      const extraTrim = 10**(-Math.max(0,extraBoostDb * .55)/20);
      damp(trim.gain,EQ.headroom(gains,current.width,context.sampleRate,current.peqBands,current.peqEnabled,current.peqPreamp) * extraTrim);
      if (current.lowCut) damp(low.frequency,current.lowCut);
      if (current.highCut) damp(high.frequency,Math.min(current.highCut,context.sampleRate*.48));
      useLow(Boolean(current.lowCut),time);
      useHigh(Boolean(current.highCut),time);
      useRadio(Boolean(current.radio),time);
      damp(bassFilter.gain,(current.bassBoost / 100) * 9);
      damp(mudFilter.gain,-(current.clearVoice / 100) * 2.5);
      damp(voiceFilter.gain,(current.clearVoice / 100) * 7);
      damp(deEsserFilter.gain,-(current.deEsser / 100) * 7);
      damp(smoothFilter.gain,-(current.highSmooth / 100) * 10);
      damp(loudLow.gain,(current.loudness / 100) * 5);
      damp(loudHigh.gain,(current.loudness / 100) * 3.5);
      updateDynamicLoudness();

      const density = Math.max(current.compressor/100, current.nightMode ? .65 : 0, (current.peakGuard/100) * .85);
      damp(comp.threshold,-14 - 16*density - (current.nightMode ? 6 : 0) - (current.peakGuard/100)*4);
      damp(comp.ratio,1 + 5*density + (current.nightMode ? 4 : 0) + (current.peakGuard/100)*6);
      damp(comp.attack,current.peakGuard > 20 || current.nightMode ? .003 : .012);
      useComp(density > 0, time, (current.compMix ?? 100) / 100);
      const centerNorm = (current.centerFocus || 0) / 100;
      const midGain = 1 + (centerNorm >= 0 ? centerNorm * .45 : centerNorm * .85);
      const sideGain = current.mono ? 0 : (current.width / 100) * (1 - (centerNorm > 0 ? centerNorm * .35 : 0));
      const gLL = (midGain + sideGain) / 2, gRL = (midGain - sideGain) / 2;
      const gainsMatrix = current.swapChannels ? [gRL, gLL, gLL, gRL] : [gLL, gRL, gRL, gLL];
      matrix.forEach((gain,index) => damp(gain.gain,gainsMatrix[index]));
      const hOn = Boolean(current.hearingCalEnabled);
      hearLeftFilters.forEach((f, idx) => damp(f.gain, hOn ? (current.hearingLeft?.[idx] || 0) : 0));
      hearRightFilters.forEach((f, idx) => damp(f.gain, hOn ? (current.hearingRight?.[idx] || 0) : 0));
      if (panner) damp(panner.pan,(current.balance || 0) / 100);
      const lrMs = Number(current.lrDelayMs) || 0;
      damp(alignDelayL.delayTime, lrMs < 0 ? Math.min(0.015, -lrMs / 1000) : 0);
      damp(alignDelayR.delayTime, lrMs > 0 ? Math.min(0.015, lrMs / 1000) : 0);
      damp(alignPhaseR.gain, current.lrPhaseInvertR ? -1 : 1);

      // Virtual Listening Room (Woodworth spherical-head ITD + room absorption + speaker distance)
      const vRoom = current.virtualRoom || 'off';
      if (vRoom === 'off') {
        damp(vRoomDry.gain, 1); damp(vRoomWet.gain, 0);
      } else {
        const headR = ((current.headCircumference || 57) / 100) / (2 * Math.PI);
        const theta = vRoom === 'nearfield' ? 0.44 : vRoom === 'large' ? 0.65 : 0.52;
        const itd = (headR / 343) * (Math.sin(theta) + theta);
        const dist = Math.max(0.5, Math.min(5.0, Number(current.speakerDistance) || 2.0));
        const absNorm = Math.max(0, Math.min(1, (Number(current.roomAbsorption) || 45) / 100));
        const baseCutoff = vRoom === 'nearfield' ? 4500 : vRoom === 'large' ? 2600 : 3400;
        const cutoff = Math.max(1200, baseCutoff * (1.25 - absNorm * 0.55));
        const baseWet = vRoom === 'nearfield' ? 0.22 : vRoom === 'large' ? 0.34 : 0.28;
        const wetAmt = Math.max(0.08, Math.min(0.45, baseWet * (0.75 + dist * 0.12) * (1.15 - absNorm * 0.35)));
        damp(vRoomDelayL.delayTime, itd);
        damp(vRoomDelayR.delayTime, itd * 1.06);
        damp(vRoomFilterL.frequency, cutoff);
        damp(vRoomFilterR.frequency, cutoff);
        damp(vRoomDry.gain, 1 - wetAmt * 0.45);
        damp(vRoomWet.gain, wetAmt);
      }

      const early = (current.earlyReflections || 0) / 100;
      damp(wetEarly.gain,early * .35);
      const reverb = current.reverb/100;
      const rType = current.reverbType || 'room';
      if (reverb && (!room || currentReverbType !== rType)) buildRoom(rType);
      const presetIrId = current.irPreset || 'off';
      if (presetIrId !== 'off' && presetIrId !== lastBuiltinIr) {
        lastBuiltinIr = presetIrId;
        if (!builtinIrCache[presetIrId]) builtinIrCache[presetIrId] = generateBuiltinIR(context, presetIrId);
        if (builtinIrCache[presetIrId]) {
          customIRBuffer = builtinIrCache[presetIrId];
          if (customIRNode) { try { irPreDelayNode.disconnect(customIRNode); } catch {} try { customIRNode.disconnect(); } catch {} }
          customIRNode = context.createConvolver();
          customIRNode.buffer = customIRBuffer;
          irPreDelayNode.connect(customIRNode).connect(wetCustomIR);
        }
      } else if (presetIrId === 'off' && lastBuiltinIr !== 'off') {
        lastBuiltinIr = 'off';
        if (!current.irEnabled) {
          customIRBuffer = null;
          if (customIRNode) { try { irPreDelayNode.disconnect(customIRNode); } catch {} try { customIRNode.disconnect(); } catch {} customIRNode = null; }
        }
      }
      const irActive = Boolean((current.irEnabled || presetIrId !== 'off') && customIRBuffer);
      const irMix = irActive ? (current.irMix / 100) : 0;
      damp(irPreDelayNode.delayTime, (current.irPreDelay || 0) / 1000);
      damp(wetCustomIR.gain, irMix);
      damp(dryRoom.gain, Math.max(0.2, 1 - reverb*.6 - early*.15 - irMix*.45));
      damp(wetRoom.gain,reverb);
    },
    clearReverb() {
      if (!room) return;
      try { vRoomOut.disconnect(room); } catch {}
      room.disconnect();
      room = undefined;
      if (last?.enabled && last.reverb) buildRoom(last.reverbType || 'room');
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
  let processor, legacyDsp = null;
  let ratio = 1, normalize = false, exciter = 0, crossfeed = 0, pureDirect = false, delayActive = false, brainwaveActive = false, lastSettings = OnigiriSound.settings();
  let gainMatchDb = 0;
  let latestMeters = {lufsM:-70, lufsI:-70, truePeakDb:-90, crestDb:0, correlation:1, rmsDb:-90};
  const dspExtra = {
    crossfeedMode:1, crossfeedModel:'standard', crossfeedAngle:30, crossfeedCutoff:700,
    warmth:0, lofi:0, chorus:0, autoPan:0, phaseInvert:false,
    resamplerQuality:'standard', formantPreserve:false,
    truePeakLimiter:true, limiterCeiling:-0.2,
    harmonicTube:0, harmonicTape:0, oversampleHarmonics:2, declipper:0,
    upsampleFactor:'off', digitalFilter:'linear_sharp', ditherMode:'off', ditherBits:24,
    harmonicsMix:1, compMix:1, bassMonoEnabled:false, bassMonoFreq:110,
    multibandEnabled:false, multibandLow:0, multibandMid:0, multibandHigh:0,
    dynamicPeqBands:[],
    resonatorEnabled:false, resonatorAmount:0, resonatorFreq:432,
    transientAttack:0, transientSustain:0, resonanceSuppress:0,
    imagerEnabled:false, imagerLow:1, imagerMid:1, imagerHigh:1, imagerAir:1,
    targetLufs:0,
    dspChainOrder:['peq','harmonics','dynamics','spatial','ir']
  };
  try {
    if (context.audioWorklet) {
      const [wasmBytes] = await Promise.all([
        fetch('vendor/signalsmith-stretch.wasm').then(r => r.ok ? r.arrayBuffer() : null).catch(() => null),
        context.audioWorklet.addModule('dsp.js')
      ]);
      processor = new AudioWorkletNode(context,'onigiri-dsp',{outputChannelCount:[2],processorOptions:{wasmBytes}});
      processor.port.onmessage = event => {
        if (event.data?.type === 'meters' && event.data.meters) latestMeters = event.data.meters;
      };
    } else if (allowLegacy && context.createScriptProcessor) {
      const wasmBytes = await fetch('vendor/signalsmith-stretch.wasm').then(r => r.ok ? r.arrayBuffer() : null).catch(() => null);
      processor = context.createScriptProcessor(4096,2,2);
      legacyDsp = new OnigiriDSPCore(context.sampleRate,wasmBytes);
      const inChans = [null,null], outChans = [null,null];
      processor.onaudioprocess = event => {
        inChans[0] = event.inputBuffer.getChannelData(0);
        inChans[1] = event.inputBuffer.getChannelData(1);
        outChans[0] = event.outputBuffer.getChannelData(0);
        outChans[1] = event.outputBuffer.getChannelData(1);
        legacyDsp.process(inChans,outChans,ratio,normalize,exciter,crossfeed,pureDirect ? null : dspExtra);
        latestMeters = legacyDsp.getMeters();
      };
    } else throw Error('Audio worklet unavailable');
    const source = context.createMediaElementSource(media), input = context.createGain();
    const replayGain = context.createGain(), abMatchGain = context.createGain();
    const tone = createSoundProcessor(context);
    const fade = context.createGain(), volume = context.createGain(), mix = context.createGain();
    const preAnalyser = context.createAnalyser();
    const analyser = context.createAnalyser(), signalAnalyser = context.createAnalyser();
    preAnalyser.fftSize = 1024; preAnalyser.smoothingTimeConstant = .78;
    analyser.fftSize = 1024; analyser.smoothingTimeConstant = .78;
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
    input.connect(preAnalyser);
    input.connect(processor).connect(tone.input);
    tone.output.connect(offset).connect(dspOut).connect(fade);
    input.connect(directIn).connect(fade);
    fade.connect(signalAnalyser);
    fade.connect(replayGain).connect(abMatchGain).connect(volume).connect(mix);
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
      // When DSP worklet is active and truePeakLimiter is enabled, worklet handles lookahead ISP limiting cleanly
      const workletHandlesLimiter = !bypassDsp && !pureDirect && dspExtra.truePeakLimiter;
      const needsFallbackLimiter = !pureDirect && !workletHandlesLimiter && (dspNeeded || Math.abs(replayGainDb) > .01 || ambience.size > 0 || brainwaveActive);
      directIn.gain.setTargetAtTime(bypassDsp ? 1 : 0,now,.015);
      dspOut.gain.setTargetAtTime(bypassDsp ? 0 : 1,now,.015);
      directOut.gain.setTargetAtTime(needsFallbackLimiter ? 0 : 1,now,.015);
      limitedOut.gain.setTargetAtTime(needsFallbackLimiter ? 1 : 0,now,.015);
      const activeExciter = pureDirect ? 0 : exciter;
      const activeCrossfeed = pureDirect ? 0 : crossfeed;
      processor.parameters?.get('exciter')?.setValueAtTime(activeExciter,now);
      processor.parameters?.get('crossfeed')?.setValueAtTime(activeCrossfeed,now);
      processor.parameters?.get('crossfeedMode')?.setValueAtTime(dspExtra.crossfeedMode,now);
      processor.parameters?.get('warmth')?.setValueAtTime(pureDirect ? 0 : dspExtra.warmth,now);
      processor.parameters?.get('lofi')?.setValueAtTime(pureDirect ? 0 : dspExtra.lofi,now);
      processor.parameters?.get('chorus')?.setValueAtTime(pureDirect ? 0 : dspExtra.chorus,now);
      processor.parameters?.get('autoPan')?.setValueAtTime(pureDirect ? 0 : dspExtra.autoPan,now);
      processor.parameters?.get('phaseInvert')?.setValueAtTime(pureDirect ? 0 : Number(dspExtra.phaseInvert),now);
      processor.port?.postMessage({
        type:'config',
        extra: pureDirect ? {
          resamplerQuality:'standard', formantPreserve:false,
          truePeakLimiter:false, harmonicTube:0, harmonicTape:0, declipper:0,
          crossfeedModel:'standard', crossfeedAngle:30, crossfeedCutoff:700,
          upsampleFactor:'off', digitalFilter:'linear_sharp', ditherMode:'off', ditherBits:24,
          harmonicsMix:1, compMix:1, bassMonoEnabled:false, bassMonoFreq:110,
          multibandEnabled:false, multibandLow:0, multibandMid:0, multibandHigh:0,
          dynamicPeqBands:[],
          resonatorEnabled:false, resonatorAmount:0, resonatorFreq:432,
          transientAttack:0, transientSustain:0, resonanceSuppress:0,
          imagerEnabled:false, imagerLow:1, imagerMid:1, imagerHigh:1, imagerAir:1,
          targetLufs:0,
          dspChainOrder:['peq','harmonics','dynamics','spatial','ir']
        } : dspExtra
      });
    }
    return {
      context,input,fade,volume,mix,brainwaveBus,offset,preAnalyser,analyser,signalAnalyser,
      setAmbience,setAmbienceMix,clearReverb:tone.clearReverb,
      setCustomIR:tone.setCustomIR,
      setMainVolume:tone.setMainVolume,
      setGainMatchOffset(db = 0) {
        gainMatchDb = Number.isFinite(db) ? Math.max(-18, Math.min(18, db)) : 0;
        abMatchGain.gain.setTargetAtTime(10 ** (gainMatchDb / 20), context.currentTime, .02);
      },
      getMeters: () => latestMeters,
      resetMeters: () => {
        latestMeters = {lufsM:-70, lufsI:-70, truePeakDb:-90, crestDb:0, correlation:1, rmsDb:-90};
        processor.port?.postMessage({type:'resetMeters'});
        legacyDsp?.resetMeters();
      },
      getSignalPath(meta = {}) {
        const dspActive = Math.abs(ratio - 1) > .00001 || normalize || OnigiriSound.active(lastSettings) || delayActive;
        const bitTransparent = Boolean(pureDirect || !dspActive);
        const stages = [];
        stages.push({id:'source', label:meta.sourceLabel || `${Math.round((meta.sourceRate || context.sampleRate)/1000 * 10)/10} kHz`, active:true});
        if (!bitTransparent) {
          if (Math.abs(ratio - 1) > .00001) {
            stages.push({id:'tuning', label:`Tuning (${dspExtra.resamplerQuality === 'ultra' ? '64-tap Kaiser' : 'Signalsmith'}${dspExtra.formantPreserve ? ' +Formant' : ''})`, active:true});
          }
          if (lastSettings.upsampleFactor !== 'off' || lastSettings.digitalFilter !== 'linear_sharp') {
            stages.push({id:'oversample', label:`${lastSettings.upsampleFactor === 'off' ? '1×' : lastSettings.upsampleFactor.toUpperCase()} (${lastSettings.digitalFilter})`, active:true});
          }
          if (OnigiriSound.bandValues(lastSettings).some(Boolean)) {
            stages.push({id:'geq', label:'10-Band GEQ', active:true});
          }
          const order = OnigiriSound.normalizeChainOrder(lastSettings.dspChainOrder);
          for (const blockId of order) {
            if (blockId === 'peq' && lastSettings.peqEnabled && lastSettings.peqBands?.some(b => b.enabled !== false)) {
              stages.push({id:'peq', label:lastSettings.peqLinearPhase ? 'Linear Phase FIR PEQ' : 'Parametric EQ (64-bit)', active:true});
            } else if (blockId === 'harmonics' && (lastSettings.harmonicTube || lastSettings.harmonicTape)) {
              stages.push({id:'harmonics', label:`Harmonics (${dspExtra.oversampleHarmonics}× OS, ${lastSettings.harmonicsMix ?? 100}%)`, active:true});
            } else if (blockId === 'dynamics' && (lastSettings.compressor || lastSettings.multibandEnabled || lastSettings.bassMonoEnabled || lastSettings.transientAttack || lastSettings.transientSustain || lastSettings.resonanceSuppress)) {
              stages.push({id:'dynamics', label:`Dynamics${lastSettings.multibandEnabled ? ' +MB' : ''}${lastSettings.bassMonoEnabled ? ' +BassMono' : ''}${lastSettings.resonanceSuppress ? ' +Soothe' : ''}`, active:true});
            } else if (blockId === 'spatial' && (lastSettings.crossfeed || (lastSettings.virtualRoom && lastSettings.virtualRoom !== 'off') || lastSettings.hearingCalEnabled || lastSettings.imagerEnabled || Math.abs(lastSettings.lrDelayMs || 0) > 0.005)) {
              stages.push({id:'spatial', label:`Spatial${lastSettings.crossfeed ? ' (' + dspExtra.crossfeedModel.toUpperCase() + ')' : ''}${lastSettings.imagerEnabled ? ' +4B-Imager' : ''}${Math.abs(lastSettings.lrDelayMs || 0) > 0.005 ? ' +Align' : ''}${lastSettings.hearingCalEnabled ? ' +EarCal' : ''}`, active:true});
            } else if (blockId === 'ir' && (lastSettings.irEnabled || (lastSettings.irPreset && lastSettings.irPreset !== 'off'))) {
              stages.push({id:'ir', label:`IR: ${lastSettings.irName || lastSettings.irPreset || 'Custom'}`, active:true});
            }
          }
          if (dspExtra.truePeakLimiter) {
            stages.push({id:'limiter', label:`True-Peak Limiter (${dspExtra.limiterCeiling} dBTP)`, active:true});
          }
          if (lastSettings.targetLufs < 0) {
            stages.push({id:'lufs', label:`Target ${lastSettings.targetLufs} LUFS`, active:true});
          }
          if (lastSettings.ditherMode && lastSettings.ditherMode !== 'off') {
            stages.push({id:'dither', label:`${lastSettings.ditherMode.toUpperCase()} ${lastSettings.ditherBits}bit`, active:true});
          }
        }
        stages.push({id:'output', label:`${meta.deviceLabel || 'Output'} (${(context.sampleRate/1000).toFixed(1)} kHz)`, active:true});
        return {bitTransparent, sampleRate:context.sampleRate, stages};
      },
      setSound(settings) {
        lastSettings = OnigiriSound.settings(settings);
        pureDirect = lastSettings.pureDirect;
        const on = lastSettings.enabled && !pureDirect;
        exciter = on ? lastSettings.exciter / 100 : 0;
        crossfeed = on ? lastSettings.crossfeed / 100 : 0;
        dspExtra.crossfeedMode = lastSettings.crossfeedMode === 'close' ? 0 : lastSettings.crossfeedMode === 'wide' ? 2 : 1;
        dspExtra.crossfeedModel = lastSettings.crossfeedModel || 'standard';
        dspExtra.crossfeedAngle = lastSettings.crossfeedAngle || 30;
        dspExtra.crossfeedCutoff = lastSettings.crossfeedCutoff || 700;
        dspExtra.warmth = on ? lastSettings.warmth / 100 : 0;
        dspExtra.lofi = on ? lastSettings.lofi / 100 : 0;
        dspExtra.chorus = on ? lastSettings.chorus / 100 : 0;
        dspExtra.autoPan = on ? lastSettings.autoPan / 100 : 0;
        dspExtra.phaseInvert = on && lastSettings.phaseInvert;
        dspExtra.resamplerQuality = lastSettings.resamplerQuality || 'standard';
        dspExtra.formantPreserve = Boolean(lastSettings.formantPreserve);
        dspExtra.truePeakLimiter = on ? Boolean(lastSettings.truePeakLimiter) : false;
        dspExtra.limiterCeiling = lastSettings.limiterCeiling ?? -0.2;
        dspExtra.harmonicTube = on ? lastSettings.harmonicTube / 100 : 0;
        dspExtra.harmonicTape = on ? lastSettings.harmonicTape / 100 : 0;
        dspExtra.oversampleHarmonics = lastSettings.oversampleHarmonics || 2;
        dspExtra.declipper = on ? lastSettings.declipper / 100 : 0;
        dspExtra.upsampleFactor = on ? (lastSettings.upsampleFactor || 'off') : 'off';
        dspExtra.digitalFilter = on ? (lastSettings.digitalFilter || 'linear_sharp') : 'linear_sharp';
        dspExtra.ditherMode = on ? (lastSettings.ditherMode || 'off') : 'off';
        dspExtra.ditherBits = lastSettings.ditherBits || 24;
        dspExtra.harmonicsMix = (lastSettings.harmonicsMix ?? 100) / 100;
        dspExtra.compMix = (lastSettings.compMix ?? 100) / 100;
        dspExtra.bassMonoEnabled = on && Boolean(lastSettings.bassMonoEnabled);
        dspExtra.bassMonoFreq = lastSettings.bassMonoFreq || 110;
        dspExtra.multibandEnabled = on && Boolean(lastSettings.multibandEnabled);
        dspExtra.multibandLow = (lastSettings.multibandLow || 0) / 100;
        dspExtra.multibandMid = (lastSettings.multibandMid || 0) / 100;
        dspExtra.multibandHigh = (lastSettings.multibandHigh || 0) / 100;
        dspExtra.dynamicPeqBands = (on && lastSettings.peqEnabled && Array.isArray(lastSettings.peqBands))
          ? lastSettings.peqBands.filter(b => b && b.enabled !== false && b.dynamic && Math.abs(b.dynRange) > 0.05)
          : [];
        dspExtra.resonatorEnabled = on && Boolean(lastSettings.resonatorEnabled);
        dspExtra.resonatorAmount = (lastSettings.resonatorAmount || 0) / 100;
        dspExtra.resonatorFreq = lastSettings.resonatorFreq || 432;
        dspExtra.transientAttack = on ? (lastSettings.transientAttack || 0) / 100 : 0;
        dspExtra.transientSustain = on ? (lastSettings.transientSustain || 0) / 100 : 0;
        dspExtra.resonanceSuppress = on ? (lastSettings.resonanceSuppress || 0) / 100 : 0;
        dspExtra.imagerEnabled = on && Boolean(lastSettings.imagerEnabled);
        dspExtra.imagerLow = (lastSettings.imagerLow ?? 100) / 100;
        dspExtra.imagerMid = (lastSettings.imagerMid ?? 100) / 100;
        dspExtra.imagerHigh = (lastSettings.imagerHigh ?? 100) / 100;
        dspExtra.imagerAir = (lastSettings.imagerAir ?? 100) / 100;
        dspExtra.targetLufs = on ? (lastSettings.targetLufs || 0) : 0;
        dspExtra.dspChainOrder = OnigiriSound.normalizeChainOrder(lastSettings.dspChainOrder);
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
