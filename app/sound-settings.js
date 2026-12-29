'use strict';
const OnigiriSound = (() => {
  const frequencies = Object.freeze([31,63,125,250,500,1000,2000,4000,8000,16000]);
  const presets = Object.freeze({
    flat:   {ja:'フラット',en:'Flat',bands:[0,0,0,0,0,0,0,0,0,0]},
    classic:{ja:'クラシック',en:'Classical',bands:[2,3,3,1,0,0,1,2,3,3]},
    pop:    {ja:'ポップ',en:'Pop',bands:[-1,1,2,3,3,2,0,-1,-1,-2]},
    jazz:   {ja:'ジャズ',en:'Jazz',bands:[3,3,2,1,-1,-2,0,2,3,2]},
    rock:   {ja:'ロック',en:'Rock',bands:[4,3,2,0,-1,-2,1,3,4,4]},
    vocal:  {ja:'ボーカル',en:'Vocal',bands:[-4,-3,-2,0,2,3,4,2,0,-1]},
    acoustic:{ja:'アコースティック',en:'Acoustic',bands:[0,1,1,0,0,1,2,3,2,1]},
    bassBoost:{ja:'バスブースト',en:'Bass boost',bands:[5,4,3,1,0,0,0,0,0,0]},
    night:  {ja:'深夜',en:'Late night',bands:[-2,0,1,2,2,2,1,0,-1,-2]},
    podcast:{ja:'語学・ポッドキャスト',en:'Podcast / Speech',bands:[-5,-3,-1,0,2,4,4,3,0,-2]},
    live:   {ja:'ライブ',en:'Live',bands:[3,2,0,-1,0,1,2,3,3,2]},
    lofi:   {ja:'Lo-Fi',en:'Lo-Fi',bands:[2,3,2,1,0,-1,-2,-4,-6,-8]}
  });
  const peqTypes = Object.freeze(['peaking','lowshelf','highshelf','notch','highpass','lowpass','allpass']);
  const peqChannels = Object.freeze(['stereo','mid','side','left','right']);
  const tuningPresets = Object.freeze([
    {id:'original',hz:440,cents:0,ja:'オリジナル (A4 = 440 Hz)',en:'Original (A4 = 440 Hz)'},
    {id:'baroque',hz:415,cents:-101.258,ja:'バロック (A4 = 415 Hz)',en:'Baroque (A4 = 415 Hz)'},
    {id:'classical',hz:430,cents:-39.798,ja:'古典派 (A4 = 430 Hz)',en:'Classical (A4 = 430 Hz)'},
    {id:'verdi',hz:432,cents:-31.766654,ja:'ヴェルディ (A4 = 432 Hz)',en:'Verdi (A4 = 432 Hz)'},
    {id:'french',hz:435,cents:-19.786,ja:'フランス標準 (A4 = 435 Hz)',en:'French (A4 = 435 Hz)'},
    {id:'orch442',hz:442,cents:7.851,ja:'オーケストラ (A4 = 442 Hz)',en:'Orchestra (A4 = 442 Hz)'},
    {id:'orch443',hz:443,cents:11.763,ja:'オーケストラ (A4 = 443 Hz)',en:'Orchestra (A4 = 443 Hz)'},
    {id:'solfeggio528',hz:443.99,cents:15.641287,ja:'ソルフェジオ (C5 = 528 Hz)',en:'Solfeggio (C5 = 528 Hz)'}
  ]);
  const effectDefaults = Object.freeze({
    lowCut:0,
    highCut:0,
    compressor:0,
    reverb:0,
    reverbType:'room',
    earlyReflections:0,
    width:100,
    exciter:0,
    crossfeed:0,
    crossfeedMode:'studio',
    crossfeedModel:'standard',
    crossfeedAngle:30,
    crossfeedCutoff:700,
    virtualRoom:'off',
    bassBoost:0,
    clearVoice:0,
    warmth:0,
    deEsser:0,
    highSmooth:0,
    loudness:0,
    dynamicLoudness:false,
    nightMode:false,
    peakGuard:0,
    truePeakLimiter:true,
    limiterCeiling:-0.2,
    harmonicTube:0,
    harmonicTape:0,
    oversampleHarmonics:2,
    declipper:0,
    balance:0,
    mono:false,
    swapChannels:false,
    centerFocus:0,
    lofi:0,
    radio:false,
    chorus:0,
    autoPan:0,
    phaseInvert:false,
    irEnabled:false,
    irName:'',
    irMix:35,
    irPreDelay:0,
    resamplerQuality:'standard',
    formantPreserve:false,
    nativeSampleRate:false,
    gainMatchAB:false
  });
  const effectPresets = Object.freeze({
    cinema:    {ja:'映画・セリフ重視',en:'Cinema & dialog',values:{clearVoice:55,nightMode:true,earlyReflections:20,reverbType:'room'}},
    lateNight: {ja:'深夜・小音量',en:'Late night',values:{nightMode:true,loudness:60,peakGuard:65,highSmooth:25}},
    headphone: {ja:'ヘッドホン・聴き疲れ防止',en:'Headphone comfort',values:{crossfeed:45,crossfeedMode:'studio',crossfeedModel:'bs2b',warmth:25,deEsser:35,highSmooth:20}},
    lofiStudy: {ja:'Lo-Fi・作業用',en:'Lo-Fi study',values:{lofi:55,warmth:35,highSmooth:35,reverb:12,reverbType:'room'}},
    bassClub:  {ja:'クラブ・重低音',en:'Club bass',values:{bassBoost:60,exciter:25,compressor:20,width:115}},
    speech:    {ja:'語学・ながら聴き',en:'Speech & study',values:{clearVoice:65,mono:true,deEsser:30,peakGuard:40}}
  });
  const clamp = (value,min,max,fallback = 0) => {
    const number = Number(value ?? fallback);
    return Number.isFinite(number) ? Math.min(max,Math.max(min,number)) : fallback;
  };
  function normalizePeqBand(band = {}) {
    return {
      enabled:band.enabled !== false,
      type:peqTypes.includes(band.type) ? band.type : 'peaking',
      freq:clamp(band.freq,20,20000,1000),
      gain:clamp(band.gain,-15,15,0),
      q:clamp(band.q,0.1,18,1.41),
      channel:peqChannels.includes(band.channel) ? band.channel : 'stereo'
    };
  }
  function settings(value = {}) {
    value ||= {};
    const reverbType = ['room','hall','ambient'].includes(value.reverbType) ? value.reverbType : 'room';
    const crossfeedMode = ['close','studio','wide'].includes(value.crossfeedMode) ? value.crossfeedMode : 'studio';
    const crossfeedModel = ['standard','bs2b','meier','chumoy'].includes(value.crossfeedModel) ? value.crossfeedModel : 'standard';
    const virtualRoom = ['off','nearfield','studio','large'].includes(value.virtualRoom) ? value.virtualRoom : 'off';
    const resamplerQuality = ['standard','ultra'].includes(value.resamplerQuality) ? value.resamplerQuality : 'standard';
    const oversampleHarmonics = [1,2,4].includes(Number(value.oversampleHarmonics)) ? Number(value.oversampleHarmonics) : 2;
    const rawPeqBands = Array.isArray(value.peqBands) ? value.peqBands.slice(0,16).map(normalizePeqBand) : [];
    return {
      mode:value.mode === 'custom' || Object.hasOwn(presets,value.mode) ? value.mode : 'flat',
      enabled:value.enabled !== false,
      pureDirect:Boolean(value.pureDirect),
      customBands:frequencies.map((_,index) => clamp(value.customBands?.[index],-12,12)),
      peqEnabled:Boolean(value.peqEnabled),
      peqLinearPhase:Boolean(value.peqLinearPhase),
      peqPreamp:clamp(value.peqPreamp,-15,15,0),
      peqBands:rawPeqBands,
      lowCut:Number(value.lowCut) > 0 ? clamp(value.lowCut,25,400) : 0,
      highCut:Number(value.highCut) > 0 ? clamp(value.highCut,3000,18000) : 0,
      compressor:clamp(value.compressor,0,100),
      reverb:clamp(value.reverb,0,50),
      reverbType,
      earlyReflections:clamp(value.earlyReflections,0,100),
      width:clamp(value.width,0,150,100),
      exciter:clamp(value.exciter,0,100),
      crossfeed:clamp(value.crossfeed,0,100),
      crossfeedMode,
      crossfeedModel,
      crossfeedAngle:clamp(value.crossfeedAngle,30,60,30),
      crossfeedCutoff:clamp(value.crossfeedCutoff,400,1500,700),
      virtualRoom,
      bassBoost:clamp(value.bassBoost,0,100),
      clearVoice:clamp(value.clearVoice,0,100),
      warmth:clamp(value.warmth,0,100),
      deEsser:clamp(value.deEsser,0,100),
      highSmooth:clamp(value.highSmooth,0,100),
      loudness:clamp(value.loudness,0,100),
      dynamicLoudness:Boolean(value.dynamicLoudness),
      nightMode:Boolean(value.nightMode),
      peakGuard:clamp(value.peakGuard,0,100),
      truePeakLimiter:value.truePeakLimiter !== false,
      limiterCeiling:clamp(value.limiterCeiling,-3,0,-0.2),
      harmonicTube:clamp(value.harmonicTube,0,100),
      harmonicTape:clamp(value.harmonicTape,0,100),
      oversampleHarmonics,
      declipper:clamp(value.declipper,0,100),
      balance:clamp(value.balance,-100,100),
      mono:Boolean(value.mono),
      swapChannels:Boolean(value.swapChannels),
      centerFocus:clamp(value.centerFocus,-100,100),
      lofi:clamp(value.lofi,0,100),
      radio:Boolean(value.radio),
      chorus:clamp(value.chorus,0,100),
      autoPan:clamp(value.autoPan,0,100),
      phaseInvert:Boolean(value.phaseInvert),
      irEnabled:Boolean(value.irEnabled),
      irName:typeof value.irName === 'string' ? value.irName.slice(0,120) : '',
      irMix:clamp(value.irMix,0,100,35),
      irPreDelay:clamp(value.irPreDelay,0,100,0),
      resamplerQuality,
      formantPreserve:Boolean(value.formantPreserve),
      nativeSampleRate:Boolean(value.nativeSampleRate),
      gainMatchAB:Boolean(value.gainMatchAB)
    };
  }
  function migrate(value,bass,mid,treble) {
    if (value) return settings(value);
    const low = clamp(bass,-12,12), center = clamp(mid,-12,12), high = clamp(treble,-12,12);
    if (!low && !center && !high) return settings();
    return settings({mode:'custom',customBands:[low,low,low*.75,low*.22,center*.5,
      center,center*.5,high*.2,high*.75,high].map(value => Math.round(value*2)/2)});
  }
  function bandValues(value) {
    return value.mode === 'custom' ? value.customBands : presets[value.mode].bands;
  }
  function active(value) {
    const hasPeq = Boolean(value.peqEnabled && Array.isArray(value.peqBands) && value.peqBands.some(b => b.enabled !== false && (Math.abs(b.gain) > 0.01 || b.type === 'highpass' || b.type === 'lowpass' || b.type === 'notch')));
    return Boolean(!value.pureDirect && value.enabled && (bandValues(value).some(Boolean) || hasPeq || value.lowCut || value.highCut ||
      value.compressor || value.reverb || value.earlyReflections || value.width !== 100 || value.exciter || value.crossfeed ||
      value.virtualRoom && value.virtualRoom !== 'off' || value.irEnabled ||
      value.bassBoost || value.clearVoice || value.warmth || value.deEsser || value.highSmooth || value.loudness || value.dynamicLoudness ||
      value.nightMode || value.peakGuard || value.harmonicTube || value.harmonicTape || value.declipper ||
      value.balance || value.mono || value.swapChannels || value.centerFocus ||
      value.lofi || value.radio || value.chorus || value.autoPan || value.phaseInvert));
  }
  function bandFrequency(freq,rate) { return Math.min(freq,rate*.465); }
  const q = 1.4;
  // Evaluate the cascaded peaking filters so overlapping boosts share headroom.
  function boostAt(points,gains,rate) {
    const filters = gains.flatMap((gain,index) => {
      if (!gain) return [];
      const w = 2*Math.PI*bandFrequency(frequencies[index],rate)/rate;
      const alpha = Math.sin(w)/(2*q), a = 10**(gain/40);
      return [{center:Math.cos(w),up:(alpha*a)**2,down:(alpha/a)**2}];
    });
    return points.map(hz => {
      const w = 2*Math.PI*hz/rate, cosine = Math.cos(w), sine = Math.sin(w)**2;
      return filters.reduce((total,filter) => {
        const center = (cosine-filter.center)**2;
        return total+10*Math.log10((center+filter.up*sine)/(center+filter.down*sine));
      },0);
    });
  }
  function biquadCoeffs(type, freq, gain, qVal, rate) {
    const f0 = Math.max(10, Math.min(rate * 0.48, freq));
    const w0 = 2 * Math.PI * f0 / rate;
    const cosW = Math.cos(w0), sinW = Math.sin(w0);
    const Q = Math.max(0.1, qVal || 1.41);
    const alpha = sinW / (2 * Q);
    const A = 10 ** (gain / 40);
    let b0 = 1, b1 = 0, b2 = 0, a0 = 1, a1 = 0, a2 = 0;
    if (type === 'peaking') {
      b0 = 1 + alpha * A; b1 = -2 * cosW; b2 = 1 - alpha * A;
      a0 = 1 + alpha / A; a1 = -2 * cosW; a2 = 1 - alpha / A;
    } else if (type === 'lowshelf') {
      const sq = 2 * Math.sqrt(A) * alpha;
      b0 = A * ((A + 1) - (A - 1) * cosW + sq);
      b1 = 2 * A * ((A - 1) - (A + 1) * cosW);
      b2 = A * ((A + 1) - (A - 1) * cosW - sq);
      a0 = (A + 1) + (A - 1) * cosW + sq;
      a1 = -2 * ((A - 1) + (A + 1) * cosW);
      a2 = (A + 1) + (A - 1) * cosW - sq;
    } else if (type === 'highshelf') {
      const sq = 2 * Math.sqrt(A) * alpha;
      b0 = A * ((A + 1) + (A - 1) * cosW + sq);
      b1 = -2 * A * ((A - 1) + (A + 1) * cosW);
      b2 = A * ((A + 1) + (A - 1) * cosW - sq);
      a0 = (A + 1) - (A - 1) * cosW + sq;
      a1 = 2 * ((A - 1) - (A + 1) * cosW);
      a2 = (A + 1) - (A - 1) * cosW - sq;
    } else if (type === 'lowpass') {
      b0 = (1 - cosW) / 2; b1 = 1 - cosW; b2 = (1 - cosW) / 2;
      a0 = 1 + alpha; a1 = -2 * cosW; a2 = 1 - alpha;
    } else if (type === 'highpass') {
      b0 = (1 + cosW) / 2; b1 = -(1 + cosW); b2 = (1 + cosW) / 2;
      a0 = 1 + alpha; a1 = -2 * cosW; a2 = 1 - alpha;
    } else if (type === 'notch') {
      b0 = 1; b1 = -2 * cosW; b2 = 1;
      a0 = 1 + alpha; a1 = -2 * cosW; a2 = 1 - alpha;
    } else if (type === 'allpass') {
      b0 = 1 - alpha; b1 = -2 * cosW; b2 = 1 + alpha;
      a0 = 1 + alpha; a1 = -2 * cosW; a2 = 1 - alpha;
    }
    return {b0:b0/a0, b1:b1/a0, b2:b2/a0, a1:a1/a0, a2:a2/a0};
  }
  function peqResponseAt(points, bands = [], rate = 48000, channelFilter = null) {
    const activeBands = (bands || []).filter(b => b && b.enabled !== false && (!channelFilter || b.channel === channelFilter || b.channel === 'stereo'));
    const coeffs = activeBands.map(b => biquadCoeffs(b.type, b.freq, b.gain, b.q, rate));
    return points.map(hz => {
      const w = 2 * Math.PI * hz / rate;
      const cos1 = Math.cos(-w), sin1 = Math.sin(-w);
      const cos2 = Math.cos(-2 * w), sin2 = Math.sin(-2 * w);
      let db = 0;
      for (const c of coeffs) {
        const nr = c.b0 + c.b1 * cos1 + c.b2 * cos2;
        const ni = c.b1 * sin1 + c.b2 * sin2;
        const dr = 1 + c.a1 * cos1 + c.a2 * cos2;
        const di = c.a1 * sin1 + c.a2 * sin2;
        const mag2 = (nr * nr + ni * ni) / Math.max(1e-12, dr * dr + di * di);
        db += 10 * Math.log10(Math.max(1e-12, mag2));
      }
      return db;
    });
  }
  function parseAutoEQ(text) {
    if (typeof text !== 'string') return {preampDb:0, bands:[]};
    let preampDb = 0;
    const bands = [];
    const typeMap = {PK:'peaking',PEQ:'peaking',LS:'lowshelf',LSC:'lowshelf',HS:'highshelf',HSC:'highshelf',LP:'lowpass',LPQ:'lowpass',HP:'highpass',HPQ:'highpass',NO:'notch',AP:'allpass'};
    for (const rawLine of text.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const pre = /^Preamp:\s*([+-]?\d+(?:\.\d+)?)\s*dB/i.exec(line);
      if (pre) { preampDb = clamp(Number(pre[1]),-15,15,0); continue; }
      const flt = /^Filter(?:\s+\d+)?:\s*(ON|OFF)\s+([A-Z]+)\s+Fc\s+(\d+(?:\.\d+)?)\s*Hz(?:\s+Gain\s+([+-]?\d+(?:\.\d+)?)\s*dB)?(?:\s+Q\s+(\d+(?:\.\d+)?))?/i.exec(line);
      if (flt && bands.length < 16) {
        const enabled = flt[1].toUpperCase() === 'ON';
        const type = typeMap[flt[2].toUpperCase()] || 'peaking';
        const freq = clamp(Number(flt[3]),20,20000,1000);
        const gain = clamp(Number(flt[4] ?? 0),-15,15,0);
        const qVal = clamp(Number(flt[5] ?? 1.41),0.1,18,1.41);
        bands.push(normalizePeqBand({enabled,type,freq,gain,q:qVal,channel:'stereo'}));
      }
    }
    return {preampDb, bands};
  }
  function iso226Offset(volume01) {
    // Reference 0dB at volume=1.0; attenuate up to -40dB as slider drops, boosting bass/treble per ISO 226
    const v = Math.max(0.02, Math.min(1, Number(volume01) || 0));
    const attenDb = -20 * Math.log10(v); // positive attenuation in dB
    const factor = Math.min(1, attenDb / 30);
    return {
      lowDb: Number((factor * 8.5).toFixed(2)),
      highDb: Number((factor * 4.5).toFixed(2))
    };
  }
  function headroom(gains,width,rate,peqBands = [],peqEnabled = false,peqPreamp = 0) {
    const points = Array.from({length:85},(_,index) => 25*2**(index/9)).filter(hz => hz < rate/2);
    points.push(...frequencies.map(hz => bandFrequency(hz,rate)));
    const geqBoost = boostAt(points,gains,rate);
    const peqBoost = peqEnabled && peqBands.length ? peqResponseAt(points,peqBands,rate) : null;
    let maxBoost = 0;
    for (let i=0;i<points.length;i++) {
      const total = geqBoost[i] + (peqBoost ? peqBoost[i] + peqPreamp : 0);
      if (total > maxBoost) maxBoost = total;
    }
    return 10**(-maxBoost/20)/Math.max(1,width/100);
  }
  return {
    frequencies,presets,peqTypes,peqChannels,tuningPresets,effectDefaults,effectPresets,
    settings,migrate,bandValues,active,q,bandFrequency,headroom,boostAt,
    normalizePeqBand,biquadCoeffs,peqResponseAt,parseAutoEQ,iso226Offset
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = OnigiriSound;
