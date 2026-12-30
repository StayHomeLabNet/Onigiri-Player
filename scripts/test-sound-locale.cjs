const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const sound = require('../app/sound-settings.js');
const locale = require('../app/locales.js');
const {appMenu} = require('../app/app-menu.cjs');

test('graphic EQ preserves custom gains and upgrades the original three-band settings', () => {
  const old = sound.migrate(null,6,-2,3);
  assert.equal(old.mode,'custom');
  assert.equal(old.customBands.length,10);
  assert.equal(old.customBands[0],6);
  assert.equal(old.customBands[5],-2);
  assert.equal(old.customBands[9],3);
  const named = sound.settings({...old,mode:'jazz'});
  assert.notDeepEqual(sound.bandValues(named),old.customBands);
  assert.deepEqual(sound.bandValues(sound.settings({...named,mode:'custom'})),old.customBands);
  assert.equal(sound.active(sound.settings({...old,enabled:false})),false);
  assert.equal(sound.active(sound.settings({exciter:40})),true);
  assert.equal(sound.active(sound.settings({crossfeed:30})),true);
  assert.equal(sound.active(sound.settings({exciter:40,crossfeed:30,pureDirect:true})),false);
  assert.equal(sound.headroom(sound.presets.flat.bands,100,48000),1);
  const stacked = Array(10).fill(12);
  const gain = sound.headroom(stacked,150,48000);
  assert.ok(gain > 0 && gain < .2);
  const response = sound.boostAt(sound.frequencies,stacked,48000).map(db => 10**(db/20)*gain*1.5);
  assert.ok(response.every(magnitude => magnitude <= 1.0001));
});

test('language selection matches Editor and locale changes include the native menu', () => {
  assert.deepEqual(Object.keys(locale.names),['en','ja','zh-CN','zh-TW','ko','es','fr','de']);
  assert.equal(locale.detect(['it-IT','fr-CA']),'fr');
  assert.equal(locale.detect('zh-Hant-HK'),'zh-TW');
  assert.equal(locale.detect('zh-Hans-SG'),'zh-CN');
  assert.equal(locale.detect('ko-KR'),'ko');
  assert.equal(locale.detect('pt-BR'),'en');
  assert.equal(locale.translate('de','Settings','設定'),'Einstellungen');
  assert.equal(locale.translate('de','{count} items','{count}項目',{count:4}),'Elemente: 4');
  for (const [lang,word] of [['zh-CN','编辑'],['zh-TW','編輯'],['ko','편집'],['es','Editar'],['fr','Modifier'],['de','Bearbeiten']]) {
    assert.ok(appMenu('darwin',lang,()=>{}).some(item => item.label === word));
  }
  const viewItems = enabled => appMenu('darwin','en',()=>{},{allowDevTools:enabled}).find(item => item.label === 'View').submenu.map(item => item.role).filter(Boolean);
  assert.ok(viewItems(true).includes('toggleDevTools'));
  assert.ok(viewItems(true).includes('reload'));
  assert.ok(!viewItems(false).includes('toggleDevTools'));
  assert.ok(!viewItems(false).includes('reload'));
  assert.ok(!viewItems(false).includes('forceReload'));
});

test('desktop and browser HTML labels have six additional-language entries', () => {
  for (const file of ['index.html','browser.html']) {
    for (const [,label] of fs.readFileSync(require.resolve('../app/'+file),'utf8')
      .matchAll(/data-en(?:-aria|-title|-placeholder)?="([^"]+)"/g)) {
      assert.ok(locale.messages[label]?.every(Boolean),file+' · '+label);
    }
  }
  for (const [label,values] of Object.entries(locale.messages)) {
    assert.equal(values.length,6,label);
    const params = text => Array.from(text.matchAll(/\{\w+\}/g),match => match[0]).sort();
    for (const value of values) assert.deepEqual(params(value),params(label),label);
  }
});

test('OnigiriDSPCore supports exact bypass, exciter, and crossfeed', () => {
  require('../app/dsp-core.js');
  const rate = 48000, n = 2048;
  const inL = new Float32Array(n), inR = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    inL[i] = .4 * Math.sin(2 * Math.PI * 7000 * i / rate);
    inR[i] = 0;
  }
  const dryL = new Float32Array(n), dryR = new Float32Array(n);
  new globalThis.OnigiriDSPCore(rate).process([inL, inR], [dryL, dryR], 1, false, 0, 0);
  assert.ok(Math.abs(dryR[500]) < 1e-6);

  const cfL = new Float32Array(n), cfR = new Float32Array(n);
  new globalThis.OnigiriDSPCore(rate).process([inL, inR], [cfL, cfR], 1, false, 0, 1);
  assert.ok(Math.abs(cfR[500]) > .001, 'crossfeed blends delayed lowpassed signal to opposite channel');

  const exL = new Float32Array(n), exR = new Float32Array(n);
  new globalThis.OnigiriDSPCore(rate).process([inL, inR], [exL, exR], 1, false, 1, 0);
  const diff = exL.reduce((sum, v, i) => sum + Math.abs(v - dryL[i]), 0) / n;
  assert.ok(diff > .001, 'exciter adds high-frequency harmonic content');
});

test('OnigiriSound exposes new EQ presets, effectDefaults, effectPresets, clamping, and active()', () => {
  const S = require('../app/sound-settings.js');
  assert.ok(S && S.presets && S.effectDefaults && S.effectPresets);

  for (const name of ['bassBoost', 'night', 'podcast', 'live', 'lofi']) {
    assert.ok(Array.isArray(S.presets[name]?.bands), `EQ preset ${name} exists`);
    assert.equal(S.presets[name].bands.length, 10);
  }
  for (const name of ['cinema', 'lateNight', 'headphone', 'lofiStudy', 'bassClub', 'speech']) {
    assert.ok(S.effectPresets[name], `Effect preset ${name} exists`);
  }

  const clamped = S.settings({
    reverbType: 'invalid',
    earlyReflections: 999,
    crossfeedMode: 'bad',
    bassBoost: -50,
    clearVoice: 150,
    warmth: 120,
    deEsser: -1,
    highSmooth: 200,
    loudness: 300,
    nightMode: 1,
    peakGuard: 500,
    balance: -999,
    mono: 1,
    swapChannels: 1,
    centerFocus: 999,
    lofi: 101,
    radio: 1,
    chorus: -10,
    autoPan: 150,
    phaseInvert: 1
  });
  assert.equal(clamped.reverbType, 'room');
  assert.equal(clamped.earlyReflections, 100);
  assert.equal(clamped.crossfeedMode, 'studio');
  assert.equal(clamped.bassBoost, 0);
  assert.equal(clamped.clearVoice, 100);
  assert.equal(clamped.warmth, 100);
  assert.equal(clamped.deEsser, 0);
  assert.equal(clamped.highSmooth, 100);
  assert.equal(clamped.loudness, 100);
  assert.equal(clamped.nightMode, true);
  assert.equal(clamped.peakGuard, 100);
  assert.equal(clamped.balance, -100);
  assert.equal(clamped.mono, true);
  assert.equal(clamped.swapChannels, true);
  assert.equal(clamped.centerFocus, 100);
  assert.equal(clamped.lofi, 100);
  assert.equal(clamped.radio, true);
  assert.equal(clamped.chorus, 0);
  assert.equal(clamped.autoPan, 100);
  assert.equal(clamped.phaseInvert, true);

  assert.equal(S.active(S.settings()), false);
  for (const patch of [
    { earlyReflections: 20 },
    { bassBoost: 15 },
    { clearVoice: 25 },
    { warmth: 20 },
    { deEsser: 30 },
    { highSmooth: 25 },
    { loudness: 20 },
    { nightMode: true },
    { peakGuard: 40 },
    { balance: -25 },
    { mono: true },
    { swapChannels: true },
    { centerFocus: 30 },
    { lofi: 25 },
    { radio: true },
    { chorus: 30 },
    { autoPan: 40 },
    { phaseInvert: true }
  ]) {
    assert.equal(S.active(S.settings(patch)), true, `active() is true for ${JSON.stringify(patch)}`);
    assert.equal(S.active(S.settings({ ...patch, pureDirect: true })), false, `pureDirect overrides ${JSON.stringify(patch)}`);
  }
});

test('OnigiriDSPCore extra effects process audio cleanly', () => {
  require('../app/dsp-core.js');
  const rate = 48000, n = 2048;
  const inL = new Float32Array(n), inR = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    inL[i] = 0.35 * Math.sin(2 * Math.PI * 440 * i / rate);
    inR[i] = 0.25 * Math.sin(2 * Math.PI * 660 * i / rate);
  }
  const dryL = new Float32Array(n), dryR = new Float32Array(n);
  new globalThis.OnigiriDSPCore(rate).process([inL, inR], [dryL, dryR], 1, false, 0, 0, {});

  const invL = new Float32Array(n), invR = new Float32Array(n);
  new globalThis.OnigiriDSPCore(rate).process([inL, inR], [invL, invR], 1, false, 0, 0, { phaseInvert: true });
  assert.ok(Math.abs(invL[200] + dryL[200]) < 1e-6, 'phaseInvert flips polarity');

  for (const extra of [
    { warmth: 0.8 },
    { lofi: 0.8 },
    { chorus: 0.8 },
    { autoPan: 0.8 },
    { crossfeedMode: 'wide' }
  ]) {
    const outL = new Float32Array(n), outR = new Float32Array(n);
    const cf = extra.crossfeedMode ? 0.8 : 0;
    new globalThis.OnigiriDSPCore(rate).process([inL, inR], [outL, outR], 1, false, 0, cf, extra);
    let diff = 0;
    for (let i = 0; i < n; i++) {
      assert.ok(Number.isFinite(outL[i]) && Number.isFinite(outR[i]), `finite output for ${JSON.stringify(extra)}`);
      diff += Math.abs(outL[i] - dryL[i]) + Math.abs(outR[i] - dryR[i]);
    }
    assert.ok(diff / n > 1e-4, `DSP extra ${JSON.stringify(extra)} modifies signal`);
  }
});

test('mountSoundControls keeps EQ mode as first select and supports A/B compare, reset, and effect presets', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const vm = require('node:vm');
  globalThis.OnigiriSound = require('../app/sound-settings.js');
  const createEl = (tag) => {
    const el = {
      tagName: String(tag).toUpperCase(),
      children: [],
      className: '',
      value: '',
      checked: false,
      disabled: false,
      hidden: false,
      open: false,
      textContent: '',
      style: {},
      dataset: {},
      listeners: {},
      classList: {
        _set: new Set(),
        toggle(k, force) {
          if (force === undefined) this._set.has(k) ? this._set.delete(k) : this._set.add(k);
          else if (force) this._set.add(k);
          else this._set.delete(k);
        },
        add(...ks) { ks.forEach((k) => this._set.add(k)); },
        remove(...ks) { ks.forEach((k) => this._set.delete(k)); },
        contains(k) { return this._set.has(k); }
      },
      setAttribute(k, v) { el[k] = v; },
      appendChild(child) { el.children.push(child); return child; },
      append(...nodes) { nodes.forEach((n) => { if (n && typeof n === 'object') el.children.push(n); }); },
      replaceChildren(...nodes) { el.children = []; el.append(...nodes); },
      addEventListener(type, fn) { (el.listeners[type] ||= []).push(fn); },
      querySelector(sel) {
        const tagMatch = sel.toUpperCase();
        for (const c of el.children) {
          if (c.tagName === tagMatch) return c;
          const nested = c.querySelector?.(sel);
          if (nested) return nested;
        }
        return null;
      },
      querySelectorAll(sel) {
        const res = [];
        const walk = (node) => {
          for (const c of node.children || []) {
            if (c.tagName === sel.toUpperCase() || (sel.startsWith('.') && c.className.split(/\s+/).includes(sel.slice(1)))) res.push(c);
            walk(c);
          }
        };
        walk(el);
        return res;
      }
    };
    Object.defineProperty(el, 'innerHTML', {
      get() { return ''; },
      set(v) { if (v === '') el.children = []; }
    });
    return el;
  };
  globalThis.document = {
    createElement: createEl,
    createTextNode: (t) => ({ tagName: '#TEXT', textContent: String(t), children: [] })
  };
  const src = fs.readFileSync(path.join(__dirname, '../app/sound-controls.js'), 'utf8');
  vm.runInThisContext(src, { filename: 'app/sound-controls.js' });

  const root = createEl('div');
  const emitted = [];
  const ctl = globalThis.mountSoundControls(root, {}, {
    translate: (ja) => ja,
    onChange(next) { emitted.push(next); }
  });
  const selects = root.querySelectorAll('select');
  assert.ok(selects.length >= 2, 'selects exist');
  assert.ok(selects[0].children.some((opt) => opt.value === 'classic'), 'first select is EQ mode selector');

  const abBtn = root.querySelectorAll('button').find((b) => b.textContent.includes('A/B'));
  assert.ok(abBtn, 'A/B compare button exists');
  abBtn.onclick();
  assert.equal(emitted[emitted.length - 1].pureDirect, true, 'A/B compare temporarily emits pureDirect: true');

  const resetBtn = root.querySelectorAll('button').find((b) => b.textContent.includes('リセット'));
  assert.ok(resetBtn, 'Reset effects button exists');
  ctl.replace({ bassBoost: 65, chorus: 40, mode: 'rock' });
  resetBtn.onclick();
  const afterReset = emitted[emitted.length - 1];
  assert.equal(afterReset.bassBoost, 0);
  assert.equal(afterReset.chorus, 0);
  assert.equal(afterReset.mode, 'rock', 'Reset effects preserves EQ mode');

  const fxSelect = selects.find((s) => s.children.some((opt) => opt.value === 'cinema'));
  assert.ok(fxSelect, 'effect preset select exists');
  fxSelect.value = 'cinema';
  fxSelect.onchange();
  assert.equal(emitted[emitted.length - 1].clearVoice, 55, 'Effect preset applies cinema clearVoice');
  assert.equal(emitted[emitted.length - 1].nightMode, true, 'Effect preset applies cinema nightMode');
  assert.equal(emitted[emitted.length - 1].reverbType, 'room', 'Effect preset applies cinema reverbType');
  assert.equal(fxSelect.value, 'cinema', 'Effect preset dropdown retains selected preset');
  fxSelect.value = 'headphone';
  fxSelect.onchange();
  assert.equal(fxSelect.value, 'headphone', 'Effect preset dropdown retains headphone preset');
  ctl.replace({ ...emitted[emitted.length - 1], warmth: 99 });
  assert.equal(fxSelect.value, '', 'Custom modification switches effect preset dropdown back to Manual / Custom');

  delete globalThis.document;
  delete globalThis.OnigiriSound;
});

test('OnigiriSound parses AutoEQ Equalizer APO text, evaluates PEQ response, and computes ISO 226 offset', () => {
  const sound = require('../app/sound-settings.js');
  const apo = [
    'Preamp: -4.2 dB',
    'Filter 1: ON LSC Fc 105 Hz Gain 3.5 dB Q 0.70',
    'Filter 2: ON PK Fc 2400 Hz Gain -2.5 dB Q 2.10',
    'Filter 3: OFF PK Fc 5000 Hz Gain 5.0 dB Q 1.00'
  ].join('\n');
  const parsed = sound.parseAutoEQ(apo);
  assert.equal(parsed.preampDb, -4.2);
  assert.equal(parsed.bands.length, 3);
  assert.equal(parsed.bands[0].type, 'lowshelf');
  assert.equal(parsed.bands[1].freq, 2400);
  assert.equal(parsed.bands[2].enabled, false);

  const resp = sound.peqResponseAt([100, 1000, 2400], parsed.bands, 48000);
  assert.ok(resp[0] > 1.0, 'lowshelf boosts 100 Hz');
  assert.ok(resp[2] < -1.5, 'peaking cuts 2400 Hz');

  const isoLow = sound.iso226Offset(0.1);
  const isoFull = sound.iso226Offset(1.0);
  assert.ok(isoLow.lowDb > isoFull.lowDb && isoLow.highDb > isoFull.highDb);
});

test('OnigiriDSPCore supports 64-tap Kaiser Ultra Sinc, oversampled harmonics, True-Peak limiter, LUFS meters, and Auto A4 detection', () => {
  require('../app/dsp-core.js');
  const { OnigiriDSPCore, OnigiriPitchDetector } = globalThis;
  const rate = 48000;
  const dsp = new OnigiriDSPCore(rate);
  const n = 2048;
  const inL = new Float32Array(n), inR = new Float32Array(n);
  const outL = new Float32Array(n), outR = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const s = Math.sin(2 * Math.PI * 432 * i / rate) * 1.4; // hot signal to exercise True-Peak Limiter
    inL[i] = s; inR[i] = s;
  }
  dsp.process([inL, inR], [outL, outR], 0.9818, false, 0.25, 0.4, {
    resamplerQuality: 'ultra',
    formantPreserve: true,
    harmonicTube: 0.4,
    harmonicTape: 0.3,
    oversampleHarmonics: 4,
    declipper: 0.3,
    crossfeedModel: 'bs2b',
    crossfeedAngle: 45,
    crossfeedCutoff: 700,
    truePeakLimiter: true,
    limiterCeiling: -0.5
  });
  const ceilingLin = Math.pow(10, -0.5 / 20) + 1e-4;
  let maxOut = 0;
  for (let i = 0; i < n; i++) {
    assert.ok(Number.isFinite(outL[i]) && Number.isFinite(outR[i]));
    maxOut = Math.max(maxOut, Math.abs(outL[i]), Math.abs(outR[i]));
  }
  assert.ok(maxOut <= ceilingLin, `True-Peak Limiter kept peak ${maxOut} <= ${ceilingLin}`);
  const meters = dsp.getMeters();
  assert.ok(meters.lufsM > -30 && meters.truePeakDb <= 0);
  assert.ok(Math.abs(meters.correlation - 1) < 0.1);

  // Pitch detector on 432 Hz tone
  const pcm432 = new Float32Array(8192);
  for (let i = 0; i < pcm432.length; i++) pcm432[i] = Math.sin(2 * Math.PI * 432 * i / rate);
  const det = OnigiriPitchDetector.detectA4FromPCM(pcm432, rate);
  assert.ok(Math.abs(det.a4Hz - 432) <= 1.5, `Detected A4 ~432 Hz, got ${det.a4Hz}`);
});


test('OnigiriSound and OnigiriDSPCore support upsampling, digital filters, noise-shaped dither, dynamic PEQ, multiband, bass mono, headphone DB, chain order, and IR presets', () => {
  const OnigiriSound = require('../app/sound-settings.js');
  require('../app/dsp-core.js');
  const OnigiriDSPCore = globalThis.OnigiriDSPCore;
  const s = OnigiriSound.settings({
    upsampleFactor: '2x',
    digitalFilter: 'min_phase',
    ditherMode: 'shaped',
    ditherBits: 16,
    multibandEnabled: true,
    multibandLow: -40,
    multibandMid: 25,
    multibandHigh: 15,
    bassMonoEnabled: true,
    bassMonoFreq: 120,
    hearingCalEnabled: true,
    hearingLeft: [2, 1, 0, -1, 3, 4],
    hearingRight: [0, 0, 1, 2, 1, -1],
    dspChainOrder: ['ir', 'spatial', 'dynamics', 'harmonics', 'peq'],
    harmonicsMix: 60,
    compMix: 75,
    irPreset: 'mastering_studio',
    headCircumference: 59,
    speakerDistance: 2.4,
    roomAbsorption: 55
  });
  assert.equal(s.upsampleFactor, '2x');
  assert.equal(s.digitalFilter, 'min_phase');
  assert.equal(s.ditherMode, 'shaped');
  assert.equal(s.ditherBits, 16);
  assert.equal(s.bassMonoFreq, 120);
  assert.deepEqual(s.dspChainOrder, ['ir', 'spatial', 'dynamics', 'harmonics', 'peq']);
  assert.equal(OnigiriSound.active(s), true);
  assert.ok(OnigiriSound.headphonePresets.length >= 18);
  assert.ok(OnigiriSound.builtinIRs.some(p => p.id === 'mastering_studio'));

  // Verify Bass Mono Maker sums low-frequency L/R difference to mono
  const rate = 48000, n = 4096;
  const dsp = new OnigiriDSPCore(rate, null);
  const inL = new Float32Array(n), inR = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    inL[i] = 0.5 * Math.sin(2 * Math.PI * 60 * i / rate);
    inR[i] = -0.5 * Math.sin(2 * Math.PI * 60 * i / rate); // Out-of-phase 60Hz bass
  }
  const outL = new Float32Array(n), outR = new Float32Array(n);
  dsp.process([inL, inR], [outL, outR], 1, false, 0, 0, {
    upsampleFactor: '2x',
    digitalFilter: 'apodizing',
    ditherMode: 'shaped',
    ditherBits: 20,
    bassMonoEnabled: true,
    bassMonoFreq: 120,
    multibandEnabled: true,
    multibandLow: -30,
    multibandMid: 20,
    multibandHigh: 10,
    compMix: 0.8,
    harmonicsMix: 0.7,
    dynamicPeqBands: [{freq: 6500, q: 2.0, dynThreshold: -24, dynRange: -4}],
    truePeakLimiter: true,
    limiterCeiling: -0.2
  });
  let tailDiffSq = 0;
  for (let i = n - 1024; i < n; i++) {
    assert.ok(Number.isFinite(outL[i]) && Number.isFinite(outR[i]));
    const d = outL[i] - outR[i];
    tailDiffSq += d * d;
  }
  const rmsDiff = Math.sqrt(tailDiffSq / 1024);
  assert.ok(rmsDiff < 0.05, `Bass Mono Maker should attenuate out-of-phase 60Hz difference, got rmsDiff=${rmsDiff}`);
});

test('OnigiriSound and OnigiriDSPCore support resonator, L/R alignment, transient shaper, resonance suppressor, 4-band imager, and target LUFS', () => {
  const OnigiriSound = require('../app/sound-settings.js');
  require('../app/dsp-core.js');
  const OnigiriDSPCore = globalThis.OnigiriDSPCore;
  const s = OnigiriSound.settings({
    resonatorEnabled: true,
    resonatorAmount: 55,
    resonatorFreq: 528,
    lrDelayMs: 1.25,
    lrPhaseInvertR: true,
    transientAttack: 35,
    transientSustain: -20,
    resonanceSuppress: 45,
    imagerEnabled: true,
    imagerLow: 0,
    imagerMid: 100,
    imagerHigh: 130,
    imagerAir: 150,
    targetLufs: -16
  });
  assert.equal(s.resonatorFreq, 528);
  assert.equal(s.lrDelayMs, 1.25);
  assert.equal(s.imagerAir, 150);
  assert.equal(s.targetLufs, -16);
  assert.equal(OnigiriSound.active(s), true);

  const rate = 48000, n = 2048;
  const dsp = new OnigiriDSPCore(rate, null);
  const inL = new Float32Array(n), inR = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    inL[i] = 0.25 * Math.sin(2 * Math.PI * 528 * i / rate) + 0.1 * Math.sin(2 * Math.PI * 4200 * i / rate);
    inR[i] = 0.20 * Math.sin(2 * Math.PI * 528 * i / rate) - 0.1 * Math.sin(2 * Math.PI * 4200 * i / rate);
  }
  const outL = new Float32Array(n), outR = new Float32Array(n);
  dsp.process([inL, inR], [outL, outR], 1, false, 0, 0, {
    resonatorEnabled: true, resonatorAmount: 0.55, resonatorFreq: 528,
    transientAttack: 0.35, transientSustain: -0.2, resonanceSuppress: 0.45,
    imagerEnabled: true, imagerLow: 0, imagerMid: 1, imagerHigh: 1.3, imagerAir: 1.5,
    targetLufs: -16, truePeakLimiter: true, limiterCeiling: -0.2
  });
  for (let i = 0; i < n; i++) {
    assert.ok(Number.isFinite(outL[i]) && Number.isFinite(outR[i]));
  }
});

test('Target LUFS auto-leveler holds steady without feedback oscillation and low-rate Nyquist guards remain finite', () => {
  require('../app/dsp-core.js');
  const OnigiriDSPCore = globalThis.OnigiriDSPCore;

  // 1. Low sample-rate (16 kHz) Nyquist guard with resonatorFreq=1000 (4f=4000 < 7200, 8800Hz suppressor > 7200 skipped)
  const lowRateDsp = new OnigiriDSPCore(16000, null);
  const inLow = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) inLow[i] = 0.2 * Math.sin(2 * Math.PI * 1000 * i / 16000);
  const outLowL = new Float32Array(1024), outLowR = new Float32Array(1024);
  lowRateDsp.process([inLow, inLow], [outLowL, outLowR], 1, false, 0, 0, {
    resonatorEnabled: true, resonatorAmount: 1, resonatorFreq: 1000,
    resonanceSuppress: 1
  });
  assert.ok(outLowL.every(Number.isFinite) && outLowR.every(Number.isFinite));

  // 2. Target LUFS steady-state convergence without pumping back to 0 dB
  const rate = 48000;
  const dsp = new OnigiriDSPCore(rate, null);
  const block = 512;
  const quiet = new Float32Array(block);
  for (let i = 0; i < block; i++) quiet[i] = 0.08 * Math.sin(2 * Math.PI * 1000 * i / rate); // ~ -25 LUFS
  const oL = new Float32Array(block), oR = new Float32Array(block);
  for (let b = 0; b < 180; b++) {
    dsp.process([quiet, quiet], [oL, oR], 1, false, 0, 0, {targetLufs: -16, truePeakLimiter: false});
  }
  const gainAfter180 = dsp.lufsGainDb;
  for (let b = 0; b < 60; b++) {
    dsp.process([quiet, quiet], [oL, oR], 1, false, 0, 0, {targetLufs: -16, truePeakLimiter: false});
  }
  const gainAfter240 = dsp.lufsGainDb;
  assert.ok(gainAfter240 > 4, `Expected positive boost toward -16 LUFS, got ${gainAfter240} dB`);
  assert.ok(Math.abs(gainAfter240 - gainAfter180) < 1.5, `Gain should hold steady without oscillation (${gainAfter180} -> ${gainAfter240})`);
});
