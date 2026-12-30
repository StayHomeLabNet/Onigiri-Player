const {test} = require('node:test');
const assert = require('node:assert/strict');
const {BrainwaveEngine, MAX_SAFE_GAIN, computeFrequencies} = require('../app/brainwave-engine.js');
const {RampingScheduler, PRESETS} = require('../app/ramping-scheduler.js');

function mockParam(initial = 0) {
  return {
    value: initial,
    events: [],
    setValueAtTime(v, t) { this.value = v; this.events.push(['set', v, t]); },
    linearRampToValueAtTime(v, t) { this.value = v; this.events.push(['linear', v, t]); },
    setTargetAtTime(v, t) { this.value = v; this.events.push(['target', v, t]); },
    cancelScheduledValues(t) { this.events.push(['cancel', t]); }
  };
}

function mockContext() {
  const created = { mergers: [], filters: [], oscillators: [], gains: [] };
  const makeNode = (extra = {}) => ({
    ...extra,
    connect(dest) { return dest; },
    disconnect() {}
  });
  return {
    currentTime: 0,
    created,
    createChannelMerger(ch) { const n = makeNode({ channels: ch }); created.mergers.push(n); return n; },
    createGain() { const n = makeNode({ gain: mockParam(1) }); created.gains.push(n); return n; },
    createOscillator() { const n = makeNode({ type: 'sine', frequency: mockParam(440), start() {}, stop() {} }); created.oscillators.push(n); return n; },
    createBiquadFilter() { const n = makeNode({ type: 'lowpass', frequency: mockParam(100) }); created.filters.push(n); return n; }
  };
}

test('computeFrequencies handles Pure, Binaural, Monaural, Isochronic, and -1 Oct', () => {
  const bin = computeFrequencies(432, 6, 'binaural', false);
  assert.equal(bin.left, 429);
  assert.equal(bin.right, 435);
  assert.equal(bin.delta, 6);

  const oct = computeFrequencies(741, 10, 'binaural', true);
  assert.equal(oct.carrier, 370.5);
  assert.equal(oct.left, 365.5);
  assert.equal(oct.right, 375.5);

  const iso = computeFrequencies(963, 40, 'isochronic', true);
  assert.equal(iso.carrier, 481.5);
  assert.equal(iso.left, 481.5);
  assert.equal(iso.delta, 40);
});

test('BrainwaveEngine uses ChannelMergerNode(2), caps gain at -6dB, and lowpasses Isochronic LFO', () => {
  const ctx = mockContext();
  const dest = { connect() {}, disconnect() {} };
  const engine = new BrainwaveEngine(ctx, dest);

  engine.setParams({ carrierHz: 432, deltaHz: 6, mode: 'binaural', octaveDown: false, gainLevel: 1.0 });
  assert.equal(ctx.created.mergers.length, 1);
  assert.equal(ctx.created.mergers[0].channels, 2);
  assert.equal(engine.gainLevel, MAX_SAFE_GAIN);
  assert.equal(engine._nodes.lToL.gain.value, 1);
  assert.equal(engine._nodes.lToR.gain.value, 0);
  assert.equal(engine._nodes.rToL.gain.value, 0);
  assert.equal(engine._nodes.rToR.gain.value, 1);

  engine.setParams({ mode: 'isochronic', deltaHz: 40 });
  assert.equal(ctx.created.filters[0].type, 'lowpass');
  assert.ok(ctx.created.filters[0].frequency.value <= 120);

  engine.testChannels();
  assert.ok(ctx.created.mergers.length === 2);
  engine.dispose();
});

test('RampingScheduler presets, pause/resume, and completion bell work accurately', () => {
  assert.ok(PRESETS.deepMeditation && PRESETS.quickRelax && PRESETS.focus40);
  const ctx = mockContext();
  const engine = new BrainwaveEngine(ctx, { connect() {}, disconnect() {} });
  let bellCalls = 0;
  const sched = new RampingScheduler({
    engine,
    onComplete: ({ endWithBell }) => { if (endWithBell) bellCalls++; }
  });
  sched.setPreset('deepMeditation');
  assert.equal(sched.totalSec, 1200);
  assert.equal(sched.deltaAt(0), 14);
  assert.equal(sched.deltaAt(300), 6);
  assert.equal(sched.deltaAt(1020), 6);
  assert.equal(sched.deltaAt(1200), 12);

  sched.start(0.2);
  assert.equal(sched.status, 'running');
  sched.elapsedSec = 150;
  sched._startedAt = Date.now();
  sched.pause();
  assert.equal(sched.status, 'paused');
  assert.ok(sched.elapsedSec >= 150);

  sched.resume(0.2);
  assert.equal(sched.status, 'running');
  sched._finish();
  assert.equal(sched.status, 'completed');
  assert.equal(bellCalls, 1);
});

test('BrainwaveEngine uses cancelAndHoldAtTime when available to avoid click discontinuities', () => {
  const ctx = mockContext();
  const makeHoldParam = (initial = 0) => {
    const p = mockParam(initial);
    p.cancelAndHoldAtTime = t => { p.events.push(['cancelAndHold', t]); };
    return p;
  };
  ctx.createGain = () => ({ gain: makeHoldParam(1), connect(d) { return d; }, disconnect() {} });
  ctx.createOscillator = () => ({ type: 'sine', frequency: makeHoldParam(440), start() {}, stop() {}, connect(d) { return d; }, disconnect() {} });

  const engine = new BrainwaveEngine(ctx, { connect() {}, disconnect() {} });
  engine.setParams({ carrierHz: 741, deltaHz: 10, mode: 'binaural', octaveDown: true, gainLevel: 0.25 });
  assert.equal(engine._nodes.oscL.frequency.value, 365.5);
  assert.equal(engine._nodes.oscR.frequency.value, 375.5);

  engine._nodes.fadeGain.gain.events.length = 0;
  engine.setParams({ mode: 'isochronic' });
  const fadeEvents = engine._nodes.fadeGain.gain.events;
  assert.equal(fadeEvents[0][0], 'cancelAndHold');
  assert.equal(fadeEvents[1][0], 'linear');

  engine._nodes.fadeGain.gain.events.length = 0;
  engine.stop(0.3);
  assert.equal(engine._nodes.fadeGain.gain.events[0][0], 'cancelAndHold');
  assert.equal(engine._nodes.fadeGain.gain.events[1][0], 'linear');
  assert.equal(engine._nodes.fadeGain.gain.events[1][1], 0);
  engine.dispose();
});

test('BrainwaveEngine supports toneShape (warm) and pulseShape (sharp)', () => {
  const ctx = mockContext();
  let waveCreated = false;
  ctx.createPeriodicWave = () => { waveCreated = true; return { mockWave: true }; };
  ctx.createOscillator = () => ({
    type: 'sine',
    frequency: mockParam(440),
    setPeriodicWave(w) { this.periodicWave = w; },
    start() {},
    stop() {},
    connect(d) { return d; },
    disconnect() {}
  });
  const engine = new BrainwaveEngine(ctx, { connect() {}, disconnect() {} });
  engine.setParams({ mode: 'isochronic', deltaHz: 40, toneShape: 'warm', pulseShape: 'sharp', gainLevel: 0.2 });
  assert.equal(waveCreated, true);
  assert.ok(engine._nodes.oscL.periodicWave?.mockWave);
  assert.equal(engine._nodes.lfoOsc.type, 'square');
  assert.ok(engine._nodes.lfoFilter.frequency.value >= 110);
  engine.dispose();
});

test('RampingScheduler supports custom presets, phaseAt, and seek', () => {
  const ctx = mockContext();
  const engine = new BrainwaveEngine(ctx, { connect() {}, disconnect() {} });
  const sched = new RampingScheduler({ engine });
  sched.setCustomPresets([{
    id: 'custom-1',
    name: 'Power Nap',
    carrierHz: 432,
    octaveDown: true,
    mode: 'binaural',
    endWithBell: false,
    phases: [
      { labelJa: '導入', labelEn: 'Intro', durationSec: 120, startHz: 14, endHz: 6 },
      { labelJa: '維持', labelEn: 'Hold', durationSec: 180, startHz: 6, endHz: 6 }
    ]
  }]);
  sched.setPreset('custom-1');
  assert.equal(sched.totalSec, 300);
  assert.equal(sched.preset.custom, true);
  assert.equal(sched.phaseAt(60).labelEn, 'Intro');
  assert.equal(sched.phaseAt(200).labelEn, 'Hold');

  sched.start(0.2);
  sched.seek(180);
  assert.equal(sched.elapsedSec, 180);
  assert.equal(sched.deltaAt(180), 6);
  sched.reset();
});

test('RampingScheduler.updateControls updates gainLevel (mute/fade) and tone/pulse shapes live without disrupting frequency ramps', () => {
  const ctx = mockContext();
  ctx.createPeriodicWave = () => ({ mockWave: true });
  ctx.createOscillator = () => ({
    type: 'sine',
    frequency: mockParam(440),
    setPeriodicWave(w) { this.periodicWave = w; },
    start() {},
    stop() {},
    connect(d) { return d; },
    disconnect() {}
  });
  const engine = new BrainwaveEngine(ctx, { connect() {}, disconnect() {} });
  const sched = new RampingScheduler({ engine });
  sched.setPreset('quickRelax');
  sched.start(0.2);

  const oscLEventsBefore = engine._nodes.oscL.frequency.events.length;
  // Mute tone channel while ramping is active
  sched.updateControls({ gainLevel: 0, toneShape: 'warm', pulseShape: 'sharp' });
  assert.equal(engine.gainLevel, 0, 'live mute sets gainLevel to 0');
  assert.equal(engine._nodes.oscL.frequency.events.length, oscLEventsBefore, 'frequency ramp schedule is preserved');
  assert.ok(engine._nodes.oscL.periodicWave?.mockWave, 'live warm toneShape applied during ramping');
  assert.equal(engine._nodes.lfoOsc.type, 'square', 'live sharp pulseShape applied during ramping');

  // Unmute / fade adjust
  sched.updateControls({ gainLevel: 0.15 });
  assert.equal(engine.gainLevel, 0.15);
  sched.reset();
});
