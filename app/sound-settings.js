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
    acoustic:{ja:'アコースティック',en:'Acoustic',bands:[0,1,1,0,0,1,2,3,2,1]}
  });
  const clamp = (value,min,max,fallback = 0) => {
    const number = Number(value ?? fallback);
    return Number.isFinite(number) ? Math.min(max,Math.max(min,number)) : fallback;
  };
  function settings(value = {}) {
    value ||= {};
    return {
      mode:value.mode === 'custom' || Object.hasOwn(presets,value.mode) ? value.mode : 'flat',
      enabled:value.enabled !== false,
      pureDirect:Boolean(value.pureDirect),
      customBands:frequencies.map((_,index) => clamp(value.customBands?.[index],-12,12)),
      lowCut:Number(value.lowCut) > 0 ? clamp(value.lowCut,25,400) : 0,
      highCut:Number(value.highCut) > 0 ? clamp(value.highCut,3000,18000) : 0,
      compressor:clamp(value.compressor,0,100),
      reverb:clamp(value.reverb,0,50),
      width:clamp(value.width,0,150,100),
      exciter:clamp(value.exciter,0,100),
      crossfeed:clamp(value.crossfeed,0,100)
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
      value.compressor || value.reverb || value.width !== 100 || value.exciter || value.crossfeed));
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
  return {frequencies,presets,settings,migrate,bandValues,active,q,bandFrequency,headroom,boostAt};
})();
if (typeof module !== 'undefined' && module.exports) module.exports = OnigiriSound;
