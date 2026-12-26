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
    bassBoost:0,
    clearVoice:0,
    warmth:0,
    deEsser:0,
    highSmooth:0,
    loudness:0,
    nightMode:false,
    peakGuard:0,
    balance:0,
    mono:false,
    swapChannels:false,
    centerFocus:0,
    lofi:0,
    radio:false,
    chorus:0,
    autoPan:0,
    phaseInvert:false
  });
  const effectPresets = Object.freeze({
    cinema:    {ja:'映画・セリフ重視',en:'Cinema & dialog',values:{clearVoice:55,nightMode:true,earlyReflections:20,reverbType:'room'}},
    lateNight: {ja:'深夜・小音量',en:'Late night',values:{nightMode:true,loudness:60,peakGuard:65,highSmooth:25}},
    headphone: {ja:'ヘッドホン・聴き疲れ防止',en:'Headphone comfort',values:{crossfeed:45,crossfeedMode:'studio',warmth:25,deEsser:35,highSmooth:20}},
    lofiStudy: {ja:'Lo-Fi・作業用',en:'Lo-Fi study',values:{lofi:55,warmth:35,highSmooth:35,reverb:12,reverbType:'room'}},
    bassClub:  {ja:'クラブ・重低音',en:'Club bass',values:{bassBoost:60,exciter:25,compressor:20,width:115}},
    speech:    {ja:'語学・ながら聴き',en:'Speech & study',values:{clearVoice:65,mono:true,deEsser:30,peakGuard:40}}
  });
  const clamp = (value,min,max,fallback = 0) => {
    const number = Number(value ?? fallback);
    return Number.isFinite(number) ? Math.min(max,Math.max(min,number)) : fallback;
  };
  function settings(value = {}) {
    value ||= {};
    const reverbType = ['room','hall','ambient'].includes(value.reverbType) ? value.reverbType : 'room';
    const crossfeedMode = ['close','studio','wide'].includes(value.crossfeedMode) ? value.crossfeedMode : 'studio';
    return {
      mode:value.mode === 'custom' || Object.hasOwn(presets,value.mode) ? value.mode : 'flat',
      enabled:value.enabled !== false,
      pureDirect:Boolean(value.pureDirect),
      customBands:frequencies.map((_,index) => clamp(value.customBands?.[index],-12,12)),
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
      bassBoost:clamp(value.bassBoost,0,100),
      clearVoice:clamp(value.clearVoice,0,100),
      warmth:clamp(value.warmth,0,100),
      deEsser:clamp(value.deEsser,0,100),
      highSmooth:clamp(value.highSmooth,0,100),
      loudness:clamp(value.loudness,0,100),
      nightMode:Boolean(value.nightMode),
      peakGuard:clamp(value.peakGuard,0,100),
      balance:clamp(value.balance,-100,100),
      mono:Boolean(value.mono),
      swapChannels:Boolean(value.swapChannels),
      centerFocus:clamp(value.centerFocus,-100,100),
      lofi:clamp(value.lofi,0,100),
      radio:Boolean(value.radio),
      chorus:clamp(value.chorus,0,100),
      autoPan:clamp(value.autoPan,0,100),
      phaseInvert:Boolean(value.phaseInvert)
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
    return Boolean(!value.pureDirect && value.enabled && (bandValues(value).some(Boolean) || value.lowCut || value.highCut ||
      value.compressor || value.reverb || value.earlyReflections || value.width !== 100 || value.exciter || value.crossfeed ||
      value.bassBoost || value.clearVoice || value.warmth || value.deEsser || value.highSmooth || value.loudness ||
      value.nightMode || value.peakGuard || value.balance || value.mono || value.swapChannels || value.centerFocus ||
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
  function headroom(gains,width,rate) {
    const points = Array.from({length:85},(_,index) => 25*2**(index/9)).filter(hz => hz < rate/2);
    points.push(...frequencies.map(hz => bandFrequency(hz,rate)));
    const boost = Math.max(0,...boostAt(points,gains,rate));
    return 10**(-boost/20)/Math.max(1,width/100);
  }
  return {frequencies,presets,effectDefaults,effectPresets,settings,migrate,bandValues,active,q,bandFrequency,headroom,boostAt};
})();
if (typeof module !== 'undefined' && module.exports) module.exports = OnigiriSound;
