const { test } = require('node:test');
const assert = require('node:assert/strict');
const { VisualizerRenderer, MODES, MODE_IDS } = require('../app/visualizer-engine.js');

function mockCanvas(w = 320, h = 120) {
  const ops = [];
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    font: '',
    textAlign: 'left',
    clearRect(...a) { ops.push(['clear', ...a]); },
    fillRect(...a) { ops.push(['fillRect', ...a]); },
    beginPath() { ops.push(['beginPath']); },
    closePath() {},
    moveTo(...a) { ops.push(['moveTo', ...a]); },
    lineTo(...a) { ops.push(['lineTo', ...a]); },
    arc(...a) { ops.push(['arc', ...a]); },
    stroke() { ops.push(['stroke']); },
    fill() { ops.push(['fill']); },
    fillText(...a) { ops.push(['fillText', ...a]); },
    save() {},
    restore() {},
    translate() {},
    drawImage() {},
    createLinearGradient() { return { addColorStop() {} }; }
  };
  return { width: w, height: h, ops, getContext: () => ctx };
}

function mockAnalyser(binCount = 256, fftSize = 512) {
  return {
    frequencyBinCount: binCount,
    fftSize,
    getByteFrequencyData(arr) {
      for (let i = 0; i < arr.length; i++) arr[i] = (i * 7 + 40) % 256;
    },
    getByteTimeDomainData(arr) {
      for (let i = 0; i < arr.length; i++) arr[i] = 128 + Math.round(Math.sin(i * 0.2) * 80);
    }
  };
}

test('OnigiriVisualizer exposes all 8 modes and renders each without error', () => {
  assert.equal(MODES.length, 8);
  assert.deepEqual(MODE_IDS, ['spectrum', 'radial', 'waveform', 'fractal', 'vu', 'spectrogram', 'cymatics', 'reactive3d']);

  const renderer = new VisualizerRenderer();
  const analyser = mockAnalyser();
  for (const mode of MODE_IDS) {
    const canvas = mockCanvas();
    renderer.render(canvas, analyser, mode, 48000, { accent: '#a5adff', teal: '#61daca' });
    assert.ok(canvas.ops.length > 0, `Expected draw ops for mode ${mode}`);
  }
});
