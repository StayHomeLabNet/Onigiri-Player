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
    upsampleFactor:'off',
    digitalFilter:'linear_sharp',
    ditherMode:'off',
    ditherBits:24,
    multibandEnabled:false,
    multibandLow:0,
    multibandMid:0,
    multibandHigh:0,
    bassMonoEnabled:false,
    bassMonoFreq:110,
    hearingCalEnabled:false,
    hearingLeft:[0,0,0,0,0,0],
    hearingRight:[0,0,0,0,0,0],
    dspChainOrder:['peq','harmonics','dynamics','spatial','ir'],
    harmonicsMix:100,
    compMix:100,
    irPreset:'off',
    headCircumference:57,
    speakerDistance:2.0,
    roomAbsorption:45,
    resonatorEnabled:false,
    resonatorAmount:0,
    resonatorFreq:432,
    lrDelayMs:0,
    lrPhaseInvertR:false,
    transientAttack:0,
    transientSustain:0,
    resonanceSuppress:0,
    imagerEnabled:false,
    imagerLow:100,
    imagerMid:100,
    imagerHigh:100,
    imagerAir:100,
    targetLufs:0,
    gainMatchAB:false
  });
  const hearingFreqs = Object.freeze([250,500,1000,2000,4000,8000]);
  const defaultChainOrder = Object.freeze(['peq','harmonics','dynamics','spatial','ir']);
  const builtinIRs = Object.freeze([
    {id:'off',ja:'なし',en:'Off'},
    {id:'mastering_studio',ja:'マスタリングスタジオ',en:'Mastering Studio'},
    {id:'concert_hall',ja:'コンサートホール',en:'Concert Hall'},
    {id:'nearfield_desk',ja:'ニアフィールド',en:'Nearfield Desk'},
    {id:'vintage_tube',ja:'ヴィンテージ真空管',en:'Vintage Tube'},
    {id:'tape_room',ja:'テープ・ルーム',en:'Tape Room'}
  ]);
  const headphonePresets = Object.freeze([
    // Apple
    {id:'airpods_pro2',brand:'Apple',name:'AirPods Pro 2',type:'TWS',preamp:-3.5,bands:[{freq:60,gain:-1.5,q:1.1},{freq:240,gain:-1.8,q:1.4},{freq:1200,gain:1.4,q:1.6},{freq:3200,gain:2.8,q:1.8},{freq:6500,gain:-2.2,q:2.2},{freq:10500,gain:1.5,q:1.5}]},
    {id:'airpods_4_anc',brand:'Apple',name:'AirPods 4 (ANC)',type:'TWS',preamp:-3.8,bands:[{freq:50,gain:3.2,q:0.75,type:'lowshelf'},{freq:240,gain:-1.6,q:1.3},{freq:2800,gain:2.2,q:1.6},{freq:6200,gain:-1.8,q:2.1}]},
    {id:'airpods_max',brand:'Apple',name:'AirPods Max',type:'Wireless Over-Ear',preamp:-4.2,bands:[{freq:85,gain:-2.0,q:1.0},{freq:300,gain:-1.5,q:1.3},{freq:1800,gain:2.5,q:1.4},{freq:4200,gain:3.2,q:1.8},{freq:8200,gain:-2.5,q:2.5}]},
    {id:'earpods',brand:'Apple',name:'EarPods (Wired)',type:'Earbud',preamp:-6.0,bands:[{freq:50,gain:5.8,q:0.7,type:'lowshelf'},{freq:260,gain:-1.8,q:1.2},{freq:2400,gain:-2.5,q:1.6},{freq:5800,gain:2.4,q:1.8}]},
    // JBL
    {id:'jbl_wave_buds2',brand:'JBL',name:'Wave Buds 2',type:'TWS',preamp:-3.8,bands:[{freq:75,gain:-2.8,q:0.95},{freq:240,gain:-1.8,q:1.3},{freq:1400,gain:1.6,q:1.5},{freq:3100,gain:3.2,q:1.6},{freq:6800,gain:-2.4,q:2.2},{freq:11000,gain:1.8,q:1.4}]},
    {id:'jbl_tune_buds',brand:'JBL',name:'Tune Buds',type:'TWS',preamp:-4.0,bands:[{freq:70,gain:-3.2,q:0.9},{freq:250,gain:-1.6,q:1.3},{freq:1600,gain:1.4,q:1.5},{freq:3300,gain:3.0,q:1.7},{freq:7200,gain:-2.2,q:2.3}]},
    {id:'jbl_live_pro2',brand:'JBL',name:'Live Pro 2 TWS',type:'TWS',preamp:-3.4,bands:[{freq:85,gain:-2.2,q:1.0},{freq:260,gain:-1.4,q:1.4},{freq:2900,gain:2.2,q:1.7},{freq:6400,gain:-1.8,q:2.2},{freq:11500,gain:1.4,q:1.5}]},
    {id:'jbl_tour_pro2',brand:'JBL',name:'Tour Pro 2',type:'TWS',preamp:-3.2,bands:[{freq:80,gain:-2.0,q:1.0},{freq:300,gain:-1.2,q:1.4},{freq:2600,gain:2.0,q:1.6},{freq:6000,gain:-2.2,q:2.4}]},
    {id:'jbl_tour_pro3',brand:'JBL',name:'Tour Pro 3',type:'TWS',preamp:-2.8,bands:[{freq:75,gain:-1.6,q:1.0},{freq:240,gain:-1.0,q:1.4},{freq:3100,gain:1.8,q:1.8},{freq:7000,gain:-1.5,q:2.2}]},
    {id:'jbl_tune_770nc',brand:'JBL',name:'Tune 770NC',type:'Wireless Over-Ear',preamp:-4.2,bands:[{freq:70,gain:-2.8,q:0.95},{freq:220,gain:-1.5,q:1.3},{freq:1800,gain:2.0,q:1.5},{freq:4200,gain:2.6,q:1.7},{freq:8200,gain:-2.4,q:2.3}]},
    {id:'jbl_live_770nc',brand:'JBL',name:'Live 770NC',type:'Wireless Over-Ear',preamp:-4.0,bands:[{freq:75,gain:-2.6,q:0.95},{freq:240,gain:-1.4,q:1.3},{freq:2200,gain:2.2,q:1.5},{freq:6800,gain:-2.0,q:2.2}]},
    // Sony (Wireless & Wired)
    {id:'wh1000xm5',brand:'Sony',name:'WH-1000XM5',type:'Wireless Over-Ear',preamp:-5.0,bands:[{freq:65,gain:-3.8,q:0.9},{freq:210,gain:-2.4,q:1.2},{freq:1100,gain:1.8,q:1.5},{freq:3100,gain:4.2,q:1.6},{freq:6800,gain:-1.6,q:2.0},{freq:11000,gain:2.0,q:1.4}]},
    {id:'wh1000xm4',brand:'Sony',name:'WH-1000XM4',type:'Wireless Over-Ear',preamp:-5.5,bands:[{freq:70,gain:-4.5,q:0.85},{freq:220,gain:-3.0,q:1.2},{freq:1400,gain:2.2,q:1.4},{freq:3400,gain:4.5,q:1.7},{freq:7500,gain:-2.0,q:2.4}]},
    {id:'wh1000xm3',brand:'Sony',name:'WH-1000XM3',type:'Wireless Over-Ear',preamp:-5.8,bands:[{freq:65,gain:-4.8,q:0.85},{freq:200,gain:-3.2,q:1.2},{freq:1500,gain:2.4,q:1.4},{freq:3600,gain:4.8,q:1.7},{freq:8000,gain:-2.4,q:2.4}]},
    {id:'wh1000xm2',brand:'Sony',name:'WH-1000XM2',type:'Wireless Over-Ear',preamp:-5.4,bands:[{freq:68,gain:-4.2,q:0.9},{freq:220,gain:-2.8,q:1.2},{freq:1600,gain:2.2,q:1.4},{freq:3800,gain:4.4,q:1.7},{freq:8200,gain:-2.2,q:2.3}]},
    {id:'wh750',brand:'Sony',name:'WH-750 (WH750)',type:'Wireless Over-Ear',preamp:-4.6,bands:[{freq:75,gain:-3.2,q:0.9},{freq:230,gain:-2.0,q:1.3},{freq:1700,gain:1.8,q:1.5},{freq:3500,gain:3.6,q:1.6},{freq:7600,gain:-2.2,q:2.3}]},
    {id:'wh_ch720n',brand:'Sony',name:'WH-CH720N',type:'Wireless Over-Ear',preamp:-4.8,bands:[{freq:70,gain:-3.4,q:0.9},{freq:210,gain:-2.2,q:1.3},{freq:1600,gain:2.0,q:1.5},{freq:3400,gain:3.8,q:1.6},{freq:7800,gain:-2.4,q:2.3}]},
    {id:'wh_ch710n',brand:'Sony',name:'WH-CH710N',type:'Wireless Over-Ear',preamp:-4.6,bands:[{freq:75,gain:-3.0,q:0.9},{freq:240,gain:-2.4,q:1.3},{freq:1800,gain:2.2,q:1.5},{freq:3600,gain:3.6,q:1.7},{freq:8200,gain:-2.6,q:2.4}]},
    {id:'wh_ch700n',brand:'Sony',name:'WH-CH700N',type:'Wireless Over-Ear',preamp:-4.5,bands:[{freq:80,gain:-2.6,q:0.95},{freq:250,gain:-2.0,q:1.3},{freq:1900,gain:2.0,q:1.5},{freq:3800,gain:3.4,q:1.7},{freq:8400,gain:-2.8,q:2.4}]},
    {id:'wh_ch520',brand:'Sony',name:'WH-CH520',type:'Wireless On-Ear',preamp:-4.2,bands:[{freq:60,gain:1.8,q:0.85},{freq:220,gain:-2.2,q:1.3},{freq:1600,gain:1.8,q:1.5},{freq:3500,gain:3.4,q:1.6},{freq:8500,gain:-2.0,q:2.2}]},
    {id:'wh_ch510',brand:'Sony',name:'WH-CH510',type:'Wireless On-Ear',preamp:-4.4,bands:[{freq:55,gain:2.4,q:0.8},{freq:240,gain:-2.0,q:1.3},{freq:2000,gain:2.2,q:1.5},{freq:4200,gain:3.2,q:1.7},{freq:9000,gain:-2.6,q:2.3}]},
    {id:'ult_wear',brand:'Sony',name:'ULT WEAR (WH-ULT900N)',type:'Wireless Over-Ear',preamp:-6.2,bands:[{freq:60,gain:-5.8,q:0.85},{freq:200,gain:-3.4,q:1.1},{freq:1600,gain:2.6,q:1.4},{freq:3500,gain:4.2,q:1.6},{freq:7800,gain:-1.8,q:2.2}]},
    {id:'wh_xb910n',brand:'Sony',name:'WH-XB910N',type:'Wireless Over-Ear',preamp:-6.0,bands:[{freq:65,gain:-5.4,q:0.85},{freq:210,gain:-3.2,q:1.15},{freq:1500,gain:2.4,q:1.4},{freq:3400,gain:4.0,q:1.6},{freq:7600,gain:-2.2,q:2.3}]},
    {id:'wh_xb900n',brand:'Sony',name:'WH-XB900N',type:'Wireless Over-Ear',preamp:-6.0,bands:[{freq:60,gain:-5.6,q:0.85},{freq:195,gain:-3.4,q:1.15},{freq:1600,gain:2.6,q:1.4},{freq:3600,gain:4.2,q:1.6},{freq:8000,gain:-2.4,q:2.4}]},
    {id:'wh_xb700',brand:'Sony',name:'WH-XB700',type:'Wireless On-Ear',preamp:-5.6,bands:[{freq:70,gain:-4.8,q:0.85},{freq:220,gain:-2.8,q:1.2},{freq:1800,gain:2.2,q:1.5},{freq:3800,gain:3.8,q:1.7},{freq:8400,gain:-2.4,q:2.3}]},
    {id:'wh_h910n',brand:'Sony',name:'WH-H910N (h.ear on 3)',type:'Wireless Over-Ear',preamp:-4.6,bands:[{freq:70,gain:-3.0,q:0.9},{freq:230,gain:-1.8,q:1.3},{freq:1700,gain:1.8,q:1.5},{freq:3500,gain:3.4,q:1.6},{freq:8000,gain:-2.0,q:2.3}]},
    {id:'wh_h900n',brand:'Sony',name:'WH-H900N (h.ear on 2)',type:'Wireless Over-Ear',preamp:-4.8,bands:[{freq:70,gain:-3.4,q:0.9},{freq:220,gain:-2.2,q:1.3},{freq:1800,gain:2.0,q:1.5},{freq:3600,gain:3.6,q:1.6},{freq:8200,gain:-2.2,q:2.3}]},
    {id:'wh_h800',brand:'Sony',name:'WH-H800 (h.ear on 2 Mini)',type:'Wireless On-Ear',preamp:-4.2,bands:[{freq:65,gain:-2.4,q:0.9},{freq:240,gain:-1.8,q:1.3},{freq:2100,gain:2.2,q:1.6},{freq:4200,gain:2.8,q:1.7},{freq:8600,gain:-2.2,q:2.3}]},
    {id:'wf1000xm5',brand:'Sony',name:'WF-1000XM5',type:'TWS',preamp:-3.8,bands:[{freq:80,gain:-2.2,q:1.0},{freq:320,gain:-1.2,q:1.4},{freq:2600,gain:3.4,q:1.6},{freq:5800,gain:2.6,q:2.0},{freq:9500,gain:-1.8,q:2.2}]},
    {id:'wf1000xm4',brand:'Sony',name:'WF-1000XM4',type:'TWS',preamp:-4.5,bands:[{freq:75,gain:-2.6,q:1.0},{freq:240,gain:-1.8,q:1.3},{freq:2800,gain:3.6,q:1.6},{freq:6500,gain:3.0,q:1.8},{freq:10500,gain:2.2,q:1.4}]},
    {id:'wf1000xm3',brand:'Sony',name:'WF-1000XM3',type:'TWS',preamp:-4.0,bands:[{freq:70,gain:-2.4,q:1.0},{freq:250,gain:-1.6,q:1.3},{freq:2700,gain:3.0,q:1.6},{freq:6800,gain:-2.2,q:2.3}]},
    {id:'wf_c700n',brand:'Sony',name:'WF-C700N',type:'TWS',preamp:-3.6,bands:[{freq:75,gain:-2.2,q:1.0},{freq:240,gain:-1.4,q:1.3},{freq:2800,gain:2.8,q:1.6},{freq:6400,gain:-2.0,q:2.2}]},
    {id:'wf_c500',brand:'Sony',name:'WF-C500',type:'TWS',preamp:-3.8,bands:[{freq:70,gain:-2.6,q:0.95},{freq:260,gain:-1.6,q:1.3},{freq:2900,gain:2.6,q:1.6},{freq:6800,gain:-2.4,q:2.3}]},
    {id:'linkbuds_s',brand:'Sony',name:'LinkBuds S',type:'TWS',preamp:-3.4,bands:[{freq:80,gain:-2.0,q:1.0},{freq:280,gain:-1.4,q:1.4},{freq:2900,gain:2.8,q:1.7},{freq:6200,gain:-1.6,q:2.2}]},
    {id:'linkbuds_l900',brand:'Sony',name:'LinkBuds (WF-L900)',type:'TWS Open-Ring',preamp:-6.2,bands:[{freq:45,gain:5.8,q:0.7,type:'lowshelf'},{freq:160,gain:2.2,q:1.1},{freq:2400,gain:-1.8,q:1.6},{freq:6500,gain:-2.4,q:2.3}]},
    {id:'wi1000xm2',brand:'Sony',name:'WI-1000XM2',type:'Wireless Neckband',preamp:-4.2,bands:[{freq:75,gain:-2.6,q:0.95},{freq:240,gain:-1.8,q:1.3},{freq:2800,gain:3.0,q:1.6},{freq:7200,gain:-2.2,q:2.3}]},
    {id:'mdr_zx110nc',brand:'Sony',name:'MDR-ZX110NC',type:'Wired On-Ear ANC',preamp:-5.0,bands:[{freq:45,gain:3.6,q:0.75,type:'lowshelf'},{freq:220,gain:-3.4,q:1.2},{freq:1500,gain:2.4,q:1.5},{freq:3600,gain:4.2,q:1.6},{freq:8800,gain:-3.2,q:2.4}]},
    {id:'mdr_zx110',brand:'Sony',name:'MDR-ZX110',type:'Wired On-Ear',preamp:-4.8,bands:[{freq:50,gain:3.4,q:0.75,type:'lowshelf'},{freq:240,gain:-3.0,q:1.2},{freq:1600,gain:2.2,q:1.5},{freq:3800,gain:4.0,q:1.6},{freq:9000,gain:-3.0,q:2.4}]},
    {id:'mdr_zx310',brand:'Sony',name:'MDR-ZX310',type:'Wired On-Ear',preamp:-4.8,bands:[{freq:50,gain:3.2,q:0.75,type:'lowshelf'},{freq:230,gain:-3.2,q:1.2},{freq:1700,gain:2.4,q:1.5},{freq:3900,gain:3.8,q:1.6},{freq:8800,gain:-2.8,q:2.4}]},
    {id:'mdr_1am2',brand:'Sony',name:'MDR-1AM2',type:'Wired Closed-Back',preamp:-4.6,bands:[{freq:65,gain:-3.2,q:0.9},{freq:210,gain:-2.0,q:1.25},{freq:1800,gain:2.2,q:1.5},{freq:4200,gain:2.6,q:1.7},{freq:9200,gain:-3.4,q:2.5}]},
    {id:'mdr_1a',brand:'Sony',name:'MDR-1A',type:'Wired Closed-Back',preamp:-5.2,bands:[{freq:65,gain:-3.8,q:0.85},{freq:200,gain:-2.8,q:1.2},{freq:1600,gain:2.4,q:1.5},{freq:3800,gain:3.4,q:1.6},{freq:8500,gain:-2.6,q:2.4}]},
    {id:'mdr_1r',brand:'Sony',name:'MDR-1R',type:'Wired Closed-Back',preamp:-4.4,bands:[{freq:55,gain:2.2,q:0.8,type:'lowshelf'},{freq:220,gain:-2.2,q:1.25},{freq:2100,gain:2.0,q:1.5},{freq:5800,gain:2.4,q:1.8},{freq:9500,gain:-2.4,q:2.4}]},
    {id:'mdr_xb950n1',brand:'Sony',name:'MDR-XB950N1 / XB950BT',type:'Wireless Over-Ear',preamp:-6.4,bands:[{freq:60,gain:-6.0,q:0.85},{freq:190,gain:-3.8,q:1.15},{freq:1600,gain:2.8,q:1.4},{freq:3600,gain:4.2,q:1.6},{freq:8200,gain:-2.2,q:2.3}]},
    {id:'mdr_cd900st',brand:'Sony',name:'MDR-CD900ST',type:'Wired Closed-Back',preamp:-5.2,bands:[{freq:45,gain:4.8,q:0.7,type:'lowshelf'},{freq:240,gain:-1.8,q:1.3},{freq:1800,gain:-2.6,q:1.7},{freq:4200,gain:-2.2,q:2.0},{freq:8500,gain:-3.4,q:2.4}]},
    {id:'mdr_7506',brand:'Sony',name:'MDR-7506',type:'Wired Closed-Back',preamp:-4.8,bands:[{freq:50,gain:3.8,q:0.75,type:'lowshelf'},{freq:250,gain:-1.6,q:1.3},{freq:2200,gain:-1.4,q:1.6},{freq:4800,gain:-3.2,q:2.2},{freq:9200,gain:-4.5,q:2.5}]},
    {id:'mdr_m1st',brand:'Sony',name:'MDR-M1ST',type:'Wired Closed-Back',preamp:-4.4,bands:[{freq:45,gain:3.6,q:0.75,type:'lowshelf'},{freq:220,gain:-1.8,q:1.3},{freq:1600,gain:-1.8,q:1.7},{freq:3600,gain:2.2,q:1.8},{freq:8400,gain:-2.6,q:2.4}]},
    {id:'mdr_mv1',brand:'Sony',name:'MDR-MV1',type:'Wired Open-Back',preamp:-4.2,bands:[{freq:45,gain:2.6,q:0.75,type:'lowshelf'},{freq:200,gain:-1.4,q:1.3},{freq:2400,gain:1.8,q:1.6},{freq:6800,gain:-3.6,q:2.5},{freq:11000,gain:-2.0,q:2.0}]},
    {id:'mdr_ma900',brand:'Sony',name:'MDR-MA900',type:'Wired Open-Back',preamp:-5.4,bands:[{freq:40,gain:5.0,q:0.7,type:'lowshelf'},{freq:180,gain:-1.2,q:1.3},{freq:2800,gain:2.0,q:1.6},{freq:7500,gain:-2.0,q:2.2}]},
    {id:'mdr_z7m2',brand:'Sony',name:'MDR-Z7M2',type:'Wired Closed-Back',preamp:-4.6,bands:[{freq:60,gain:2.0,q:0.8,type:'lowshelf'},{freq:220,gain:-2.2,q:1.2},{freq:1900,gain:3.2,q:1.5},{freq:4800,gain:2.8,q:1.8},{freq:8500,gain:-2.4,q:2.5}]},
    {id:'mdr_z1r',brand:'Sony',name:'MDR-Z1R',type:'Wired Closed-Back',preamp:-5.0,bands:[{freq:70,gain:-2.4,q:0.9},{freq:220,gain:-2.0,q:1.2},{freq:2800,gain:4.0,q:1.6},{freq:9800,gain:-4.8,q:2.8}]},
    {id:'ier_m9',brand:'Sony',name:'IER-M9',type:'Wired IEM',preamp:-3.2,bands:[{freq:50,gain:2.4,q:0.75,type:'lowshelf'},{freq:240,gain:-1.4,q:1.3},{freq:2900,gain:2.6,q:1.7},{freq:6500,gain:1.6,q:1.8}]},
    {id:'ier_m7',brand:'Sony',name:'IER-M7',type:'Wired IEM',preamp:-3.4,bands:[{freq:55,gain:2.0,q:0.8,type:'lowshelf'},{freq:240,gain:-1.4,q:1.3},{freq:2800,gain:2.8,q:1.7},{freq:7200,gain:2.2,q:1.8}]},
    {id:'ier_z1r',brand:'Sony',name:'IER-Z1R',type:'Wired IEM',preamp:-3.6,bands:[{freq:75,gain:-2.0,q:0.95},{freq:240,gain:1.2,q:1.3},{freq:2600,gain:3.2,q:1.6},{freq:8200,gain:-2.4,q:2.4},{freq:12500,gain:-3.0,q:2.0}]},
    {id:'xba_n3',brand:'Sony',name:'XBA-N3',type:'Wired IEM',preamp:-4.0,bands:[{freq:70,gain:-2.4,q:0.95},{freq:240,gain:-1.6,q:1.3},{freq:2900,gain:3.0,q:1.6},{freq:7800,gain:-2.2,q:2.3}]},
    {id:'mdr_ex800st',brand:'Sony',name:'MDR-EX800ST (7550)',type:'Wired IEM',preamp:-4.2,bands:[{freq:45,gain:3.2,q:0.75,type:'lowshelf'},{freq:260,gain:-1.4,q:1.3},{freq:2700,gain:2.2,q:1.6},{freq:5800,gain:-2.8,q:2.4}]},
    {id:'mdr_ex155',brand:'Sony',name:'MDR-EX155',type:'Wired IEM',preamp:-4.4,bands:[{freq:70,gain:-2.8,q:0.9},{freq:250,gain:-1.8,q:1.3},{freq:2600,gain:2.8,q:1.6},{freq:7400,gain:-3.2,q:2.4}]},
    {id:'mh755',brand:'Sony',name:'MH755',type:'Wired IEM',preamp:-4.2,bands:[{freq:65,gain:-2.8,q:0.9},{freq:240,gain:-1.2,q:1.3},{freq:2800,gain:2.4,q:1.6},{freq:7200,gain:-2.0,q:2.2}]},
    // Bose, Technics, Anker, Beats
    {id:'bose_qc_ultra',brand:'Bose',name:'QuietComfort Ultra Headphones',type:'Wireless Over-Ear',preamp:-4.4,bands:[{freq:70,gain:-2.8,q:0.9},{freq:220,gain:-1.8,q:1.3},{freq:1800,gain:2.0,q:1.5},{freq:4200,gain:2.8,q:1.8},{freq:8200,gain:-2.2,q:2.4}]},
    {id:'bose_qc45',brand:'Bose',name:'QuietComfort 45',type:'Wireless Over-Ear',preamp:-4.6,bands:[{freq:75,gain:-2.2,q:0.95},{freq:240,gain:-1.6,q:1.3},{freq:2200,gain:2.2,q:1.6},{freq:7800,gain:-3.8,q:2.5}]},
    {id:'bose_qc_eb2',brand:'Bose',name:'QC Earbuds II / Ultra',type:'TWS',preamp:-4.0,bands:[{freq:70,gain:-3.0,q:0.9},{freq:240,gain:-1.5,q:1.3},{freq:2600,gain:2.6,q:1.6},{freq:6500,gain:-1.8,q:2.2}]},
    {id:'technics_az80',brand:'Technics',name:'EAH-AZ80',type:'TWS',preamp:-3.0,bands:[{freq:80,gain:-1.8,q:1.0},{freq:260,gain:-1.2,q:1.4},{freq:2800,gain:2.2,q:1.7},{freq:6800,gain:-2.0,q:2.3}]},
    {id:'anker_liberty4',brand:'Anker Soundcore',name:'Liberty 4',type:'TWS',preamp:-4.8,bands:[{freq:75,gain:-3.2,q:0.9},{freq:220,gain:-1.6,q:1.3},{freq:2400,gain:2.4,q:1.6},{freq:6800,gain:-4.5,q:2.6},{freq:11500,gain:-2.4,q:2.0}]},
    {id:'anker_q45',brand:'Anker Soundcore',name:'Space Q45',type:'Wireless Over-Ear',preamp:-4.8,bands:[{freq:70,gain:-3.4,q:0.9},{freq:240,gain:-1.8,q:1.3},{freq:2600,gain:3.0,q:1.6},{freq:8400,gain:-4.2,q:2.6}]},
    // Sennheiser
    {id:'hd600',brand:'Sennheiser',name:'HD 600',type:'Wired Open-Back',preamp:-5.2,bands:[{freq:35,gain:4.8,q:0.7,type:'lowshelf'},{freq:140,gain:-1.6,q:1.2},{freq:1600,gain:-1.2,q:1.6},{freq:3300,gain:-2.2,q:2.0},{freq:7200,gain:1.8,q:1.8},{freq:12000,gain:2.5,q:1.2}]},
    {id:'hd650',brand:'Sennheiser',name:'HD 650 / HD 6XX',type:'Wired Open-Back',preamp:-5.5,bands:[{freq:40,gain:5.0,q:0.7,type:'lowshelf'},{freq:160,gain:-2.2,q:1.1},{freq:2800,gain:-1.4,q:1.8},{freq:5500,gain:2.0,q:1.5},{freq:11500,gain:3.0,q:1.2}]},
    {id:'hd560s',brand:'Sennheiser',name:'HD 560S',type:'Wired Open-Back',preamp:-4.4,bands:[{freq:45,gain:4.0,q:0.75,type:'lowshelf'},{freq:180,gain:-1.0,q:1.3},{freq:4600,gain:-2.6,q:2.4},{freq:6800,gain:-1.8,q:2.2}]},
    {id:'hd800s',brand:'Sennheiser',name:'HD 800 S',type:'Wired Open-Back',preamp:-5.8,bands:[{freq:45,gain:5.2,q:0.75,type:'lowshelf'},{freq:220,gain:-1.4,q:1.3},{freq:2100,gain:2.8,q:1.6},{freq:6000,gain:-4.5,q:3.2},{freq:10500,gain:-2.0,q:2.2}]},
    {id:'momentum4',brand:'Sennheiser',name:'Momentum 4 Wireless',type:'Wireless Over-Ear',preamp:-4.2,bands:[{freq:65,gain:-3.2,q:0.9},{freq:210,gain:-1.8,q:1.3},{freq:2400,gain:2.2,q:1.6},{freq:6500,gain:-1.8,q:2.2}]},
    {id:'ie200',brand:'Sennheiser',name:'IE 200',type:'Wired IEM',preamp:-3.5,bands:[{freq:50,gain:2.0,q:0.8,type:'lowshelf'},{freq:280,gain:-1.5,q:1.4},{freq:2900,gain:1.8,q:1.8},{freq:7500,gain:-3.0,q:2.6}]},
    {id:'ie600',brand:'Sennheiser',name:'IE 600',type:'Wired IEM',preamp:-3.4,bands:[{freq:75,gain:-1.6,q:1.0},{freq:280,gain:-1.0,q:1.4},{freq:3100,gain:1.6,q:1.8},{freq:7800,gain:-3.4,q:2.8}]},
    // Beyerdynamic
    {id:'dt770',brand:'Beyerdynamic',name:'DT 770 Pro (80/250Ω)',type:'Wired Closed-Back',preamp:-4.8,bands:[{freq:60,gain:2.2,q:0.9},{freq:220,gain:2.5,q:1.3},{freq:3600,gain:2.4,q:1.7},{freq:8400,gain:-5.2,q:3.0},{freq:11500,gain:-2.2,q:2.0}]},
    {id:'dt880',brand:'Beyerdynamic',name:'DT 880 Pro (250Ω)',type:'Wired Semi-Open',preamp:-5.2,bands:[{freq:45,gain:4.8,q:0.75,type:'lowshelf'},{freq:220,gain:-1.2,q:1.3},{freq:3200,gain:1.6,q:1.7},{freq:8200,gain:-5.6,q:3.0}]},
    {id:'dt990',brand:'Beyerdynamic',name:'DT 990 Pro',type:'Wired Open-Back',preamp:-5.4,bands:[{freq:45,gain:4.8,q:0.7,type:'lowshelf'},{freq:180,gain:-2.5,q:1.2},{freq:3200,gain:2.6,q:1.6},{freq:8600,gain:-6.5,q:3.2}]},
    {id:'dt1990',brand:'Beyerdynamic',name:'DT 1990 Pro',type:'Wired Open-Back',preamp:-5.0,bands:[{freq:45,gain:3.8,q:0.75,type:'lowshelf'},{freq:220,gain:-1.6,q:1.3},{freq:3400,gain:2.0,q:1.7},{freq:8100,gain:-6.0,q:3.2}]},
    // Audio-Technica & AKG
    {id:'m50x',brand:'Audio-Technica',name:'ATH-M50x',type:'Wired Closed-Back',preamp:-4.2,bands:[{freq:90,gain:-3.2,q:0.95},{freq:260,gain:1.8,q:1.3},{freq:1800,gain:-1.5,q:1.6},{freq:4200,gain:2.8,q:1.7},{freq:9800,gain:-3.0,q:2.5}]},
    {id:'m40x',brand:'Audio-Technica',name:'ATH-M40x',type:'Wired Closed-Back',preamp:-3.8,bands:[{freq:85,gain:-2.2,q:1.0},{freq:260,gain:1.4,q:1.3},{freq:2600,gain:2.0,q:1.6},{freq:8600,gain:-3.2,q:2.6}]},
    {id:'r70x',brand:'Audio-Technica',name:'ATH-R70x',type:'Wired Open-Back',preamp:-4.8,bands:[{freq:45,gain:4.4,q:0.75,type:'lowshelf'},{freq:180,gain:-1.6,q:1.3},{freq:2400,gain:1.6,q:1.6},{freq:6800,gain:-1.8,q:2.2}]},
    {id:'akg_k371',brand:'AKG',name:'K371',type:'Wired Closed-Back',preamp:-2.0,bands:[{freq:60,gain:-1.2,q:1.0},{freq:220,gain:1.2,q:1.4},{freq:4200,gain:-1.6,q:2.2},{freq:11500,gain:1.4,q:1.5}]},
    {id:'akg_k701',brand:'AKG',name:'K701 / K702',type:'Wired Open-Back',preamp:-5.4,bands:[{freq:45,gain:5.2,q:0.7,type:'lowshelf'},{freq:2200,gain:-2.6,q:1.8},{freq:6800,gain:-2.4,q:2.4}]},
    {id:'akg_k712',brand:'AKG',name:'K712 Pro',type:'Wired Open-Back',preamp:-4.6,bands:[{freq:45,gain:4.2,q:0.75,type:'lowshelf'},{freq:190,gain:-2.2,q:1.2},{freq:2600,gain:2.0,q:1.6},{freq:6800,gain:-2.8,q:2.5}]},
    // Shure, Moondrop, Truthear, 7Hz, Final
    {id:'se215',brand:'Shure',name:'SE215',type:'Wired IEM',preamp:-4.6,bands:[{freq:85,gain:-3.0,q:1.0},{freq:280,gain:-2.2,q:1.3},{freq:2800,gain:3.8,q:1.5},{freq:6500,gain:4.2,q:1.6},{freq:12000,gain:3.0,q:1.2}]},
    {id:'srh840',brand:'Shure',name:'SRH840 / SRH840A',type:'Wired Closed-Back',preamp:-3.6,bands:[{freq:65,gain:-1.8,q:1.0},{freq:220,gain:-1.5,q:1.3},{freq:2600,gain:1.8,q:1.6},{freq:8800,gain:-3.2,q:2.6}]},
    {id:'blessing3',brand:'Moondrop',name:'Blessing 3',type:'Wired IEM',preamp:-2.4,bands:[{freq:55,gain:2.2,q:0.8,type:'lowshelf'},{freq:180,gain:1.0,q:1.4},{freq:3200,gain:-1.4,q:2.0},{freq:8000,gain:-1.8,q:2.5}]},
    {id:'variations',brand:'Moondrop',name:'Variations',type:'Wired IEM',preamp:-2.6,bands:[{freq:80,gain:-1.4,q:1.0},{freq:220,gain:2.4,q:1.2},{freq:3400,gain:-1.6,q:2.0},{freq:8400,gain:-1.5,q:2.2}]},
    {id:'aria2',brand:'Moondrop',name:'Aria 2',type:'Wired IEM',preamp:-2.2,bands:[{freq:80,gain:-1.2,q:1.1},{freq:260,gain:-1.0,q:1.4},{freq:3100,gain:-1.4,q:1.9},{freq:7500,gain:-1.8,q:2.3}]},
    {id:'chu2',brand:'Moondrop',name:'Chu II',type:'Wired IEM',preamp:-2.0,bands:[{freq:80,gain:-1.2,q:1.1},{freq:2800,gain:-1.0,q:1.8},{freq:6500,gain:-2.0,q:2.4},{freq:12000,gain:1.5,q:1.5}]},
    {id:'truthear_hexa',brand:'Truthear',name:'HEXA',type:'Wired IEM',preamp:-2.8,bands:[{freq:50,gain:2.4,q:0.8,type:'lowshelf'},{freq:240,gain:1.0,q:1.4},{freq:3200,gain:-1.4,q:2.0},{freq:8200,gain:-2.0,q:2.5}]},
    {id:'truthear_red',brand:'Truthear',name:'x Crinacle Zero:RED',type:'Wired IEM',preamp:-1.8,bands:[{freq:60,gain:1.2,q:0.9},{freq:240,gain:0.8,q:1.4},{freq:3100,gain:-1.2,q:2.0},{freq:8000,gain:-1.4,q:2.3}]},
    {id:'7hz_zero2',brand:'7Hz',name:'x Crinacle Zero:2',type:'Wired IEM',preamp:-2.0,bands:[{freq:75,gain:-1.4,q:1.0},{freq:260,gain:-0.8,q:1.4},{freq:3000,gain:1.2,q:1.8},{freq:7500,gain:-1.5,q:2.4}]},
    {id:'final_e3000',brand:'Final',name:'E3000',type:'Wired IEM',preamp:-3.4,bands:[{freq:85,gain:-2.4,q:0.95},{freq:240,gain:-1.6,q:1.3},{freq:2800,gain:2.2,q:1.6},{freq:7200,gain:-1.8,q:2.2}]},
    {id:'final_a4000',brand:'Final',name:'A4000',type:'Wired IEM',preamp:-3.6,bands:[{freq:65,gain:1.4,q:0.9},{freq:240,gain:-1.2,q:1.4},{freq:3200,gain:-1.8,q:1.9},{freq:7800,gain:-3.4,q:2.6}]},
    // HIFIMAN, Focal, Koss
    {id:'sundara',brand:'HIFIMAN',name:'Sundara',type:'Wired Planar',preamp:-5.0,bands:[{freq:40,gain:4.8,q:0.75,type:'lowshelf'},{freq:2000,gain:2.4,q:1.6},{freq:5800,gain:-2.2,q:2.4},{freq:8500,gain:-2.8,q:2.6}]},
    {id:'edition_xs',brand:'HIFIMAN',name:'Edition XS',type:'Wired Planar',preamp:-4.8,bands:[{freq:40,gain:4.4,q:0.75,type:'lowshelf'},{freq:1900,gain:2.6,q:1.6},{freq:6200,gain:-2.4,q:2.4},{freq:9200,gain:-2.8,q:2.6}]},
    {id:'arya',brand:'HIFIMAN',name:'Arya Stealth',type:'Wired Planar',preamp:-4.6,bands:[{freq:40,gain:4.2,q:0.75,type:'lowshelf'},{freq:1800,gain:2.2,q:1.6},{freq:6800,gain:-3.2,q:2.6}]},
    {id:'clear',brand:'Focal',name:'Clear / Clear MG',type:'Wired Open-Back',preamp:-4.0,bands:[{freq:45,gain:3.2,q:0.75,type:'lowshelf'},{freq:1300,gain:-1.8,q:1.5},{freq:3500,gain:2.2,q:1.6},{freq:6200,gain:-2.0,q:2.4}]},
    {id:'bathys',brand:'Focal',name:'Bathys',type:'Wireless Over-Ear',preamp:-3.4,bands:[{freq:75,gain:-2.0,q:1.0},{freq:240,gain:-1.4,q:1.4},{freq:2800,gain:1.8,q:1.7},{freq:6500,gain:-2.2,q:2.4}]},
    {id:'ksc75',brand:'Koss',name:'KSC75',type:'Wired On-Ear',preamp:-6.0,bands:[{freq:50,gain:5.8,q:0.7,type:'lowshelf'},{freq:2400,gain:-2.2,q:1.7},{freq:5500,gain:-2.8,q:2.2}]},
    {id:'portapro',brand:'Koss',name:'Porta Pro',type:'Wired On-Ear',preamp:-4.8,bands:[{freq:45,gain:3.8,q:0.75,type:'lowshelf'},{freq:200,gain:-2.8,q:1.1},{freq:2600,gain:2.4,q:1.6},{freq:6200,gain:2.2,q:1.8}]}
  ]);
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
      channel:peqChannels.includes(band.channel) ? band.channel : 'stereo',
      dynamic:Boolean(band.dynamic),
      dynThreshold:clamp(band.dynThreshold,-60,0,-18),
      dynRange:clamp(band.dynRange,-12,12,0)
    };
  }
  function normalizeChainOrder(order) {
    const valid = Array.isArray(order) ? order.filter(id => defaultChainOrder.includes(id)) : [];
    const unique = [];
    for (const id of valid) if (!unique.includes(id)) unique.push(id);
    for (const id of defaultChainOrder) if (!unique.includes(id)) unique.push(id);
    return unique;
  }
  function settings(value = {}) {
    value ||= {};
    const reverbType = ['room','hall','ambient'].includes(value.reverbType) ? value.reverbType : 'room';
    const crossfeedMode = ['close','studio','wide'].includes(value.crossfeedMode) ? value.crossfeedMode : 'studio';
    const crossfeedModel = ['standard','bs2b','meier','chumoy'].includes(value.crossfeedModel) ? value.crossfeedModel : 'standard';
    const virtualRoom = ['off','nearfield','studio','large'].includes(value.virtualRoom) ? value.virtualRoom : 'off';
    const resamplerQuality = ['standard','ultra'].includes(value.resamplerQuality) ? value.resamplerQuality : 'standard';
    const oversampleHarmonics = [1,2,4].includes(Number(value.oversampleHarmonics)) ? Number(value.oversampleHarmonics) : 2;
    const upsampleFactor = ['off','2x','4x'].includes(value.upsampleFactor) ? value.upsampleFactor : 'off';
    const digitalFilter = ['linear_sharp','linear_slow','min_phase','apodizing'].includes(value.digitalFilter) ? value.digitalFilter : 'linear_sharp';
    const ditherMode = ['off','tpdf','shaped'].includes(value.ditherMode) ? value.ditherMode : 'off';
    const ditherBits = [16,20,24].includes(Number(value.ditherBits)) ? Number(value.ditherBits) : 24;
    const irPreset = builtinIRs.some(p => p.id === value.irPreset) ? value.irPreset : 'off';
    const headphonePreset = headphonePresets.some(h => h.id === value.headphonePreset) ? value.headphonePreset : '';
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
      headphonePreset,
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
      irPreset,
      irMix:clamp(value.irMix,0,100,35),
      irPreDelay:clamp(value.irPreDelay,0,100,0),
      resamplerQuality,
      formantPreserve:Boolean(value.formantPreserve),
      nativeSampleRate:Boolean(value.nativeSampleRate),
      upsampleFactor,
      digitalFilter,
      ditherMode,
      ditherBits,
      multibandEnabled:Boolean(value.multibandEnabled),
      multibandLow:clamp(value.multibandLow,-100,100,0),
      multibandMid:clamp(value.multibandMid,-100,100,0),
      multibandHigh:clamp(value.multibandHigh,-100,100,0),
      bassMonoEnabled:Boolean(value.bassMonoEnabled),
      bassMonoFreq:clamp(value.bassMonoFreq,50,250,110),
      hearingCalEnabled:Boolean(value.hearingCalEnabled),
      hearingLeft:hearingFreqs.map((_,i) => clamp(value.hearingLeft?.[i],-12,12,0)),
      hearingRight:hearingFreqs.map((_,i) => clamp(value.hearingRight?.[i],-12,12,0)),
      dspChainOrder:normalizeChainOrder(value.dspChainOrder),
      harmonicsMix:clamp(value.harmonicsMix,0,100,100),
      compMix:clamp(value.compMix,0,100,100),
      headCircumference:clamp(value.headCircumference,48,66,57),
      speakerDistance:clamp(value.speakerDistance,0.5,5.0,2.0),
      roomAbsorption:clamp(value.roomAbsorption,0,100,45),
      resonatorEnabled:Boolean(value.resonatorEnabled),
      resonatorAmount:clamp(value.resonatorAmount,0,100,0),
      resonatorFreq:clamp(value.resonatorFreq,100,1000,432),
      lrDelayMs:clamp(value.lrDelayMs,-5,5,0),
      lrPhaseInvertR:Boolean(value.lrPhaseInvertR),
      transientAttack:clamp(value.transientAttack,-100,100,0),
      transientSustain:clamp(value.transientSustain,-100,100,0),
      resonanceSuppress:clamp(value.resonanceSuppress,0,100,0),
      imagerEnabled:Boolean(value.imagerEnabled),
      imagerLow:clamp(value.imagerLow,0,200,100),
      imagerMid:clamp(value.imagerMid,0,200,100),
      imagerHigh:clamp(value.imagerHigh,0,200,100),
      imagerAir:clamp(value.imagerAir,0,200,100),
      targetLufs:clamp(value.targetLufs,-30,0,0),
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
    const hasPeq = Boolean(value.peqEnabled && Array.isArray(value.peqBands) && value.peqBands.some(b => b.enabled !== false && (Math.abs(b.gain) > 0.01 || b.type === 'highpass' || b.type === 'lowpass' || b.type === 'notch' || b.dynamic)));
    return Boolean(!value.pureDirect && value.enabled && (bandValues(value).some(Boolean) || hasPeq || value.lowCut || value.highCut ||
      value.compressor || value.reverb || value.earlyReflections || value.width !== 100 || value.exciter || value.crossfeed ||
      value.virtualRoom && value.virtualRoom !== 'off' || value.irEnabled || (value.irPreset && value.irPreset !== 'off') ||
      value.bassBoost || value.clearVoice || value.warmth || value.deEsser || value.highSmooth || value.loudness || value.dynamicLoudness ||
      value.nightMode || value.peakGuard || value.harmonicTube || value.harmonicTape || value.declipper ||
      value.balance || value.mono || value.swapChannels || value.centerFocus ||
      value.lofi || value.radio || value.chorus || value.autoPan || value.phaseInvert ||
      (value.upsampleFactor && value.upsampleFactor !== 'off') || (value.digitalFilter && value.digitalFilter !== 'linear_sharp') ||
      (value.ditherMode && value.ditherMode !== 'off') ||
      (value.multibandEnabled && (value.multibandLow || value.multibandMid || value.multibandHigh)) ||
      value.bassMonoEnabled ||
      (value.hearingCalEnabled && (value.hearingLeft?.some(Boolean) || value.hearingRight?.some(Boolean))) ||
      (value.resonatorEnabled && value.resonatorAmount > 0) ||
      Math.abs(value.lrDelayMs || 0) > 0.005 || value.lrPhaseInvertR ||
      value.transientAttack || value.transientSustain || value.resonanceSuppress ||
      (value.imagerEnabled && (value.imagerLow !== 100 || value.imagerMid !== 100 || value.imagerHigh !== 100 || value.imagerAir !== 100)) ||
      (value.targetLufs && value.targetLufs < 0)));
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
    hearingFreqs,defaultChainOrder,builtinIRs,headphonePresets,
    settings,migrate,bandValues,active,q,bandFrequency,headroom,boostAt,
    normalizePeqBand,normalizeChainOrder,biquadCoeffs,peqResponseAt,parseAutoEQ,iso226Offset
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = OnigiriSound;
