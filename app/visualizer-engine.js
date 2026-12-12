'use strict';

// 8-mode Audio Visualizer renderer for Music, Relaxation, and Meditation modes.
(function (root) {
  const MODES = [
    { id: 'spectrum', ja: 'スペクトラム', en: 'Spectrum' },
    { id: 'radial', ja: '円形（ラジアル）', en: 'Radial' },
    { id: 'waveform', ja: '波形・リサージュ', en: 'Waveform' },
    { id: 'fractal', ja: 'フラクタル幾何学', en: 'Fractal' },
    { id: 'vu', ja: 'VUメーター', en: 'VU Meter' },
    { id: 'spectrogram', ja: 'スペクトログラム', en: 'Spectrogram' },
    { id: 'cymatics', ja: 'サイマティクス', en: 'Cymatics' },
    { id: 'reactive3d', ja: '3Dオーディオリアクティブ', en: '3D Reactive' }
  ];

  const MODE_IDS = MODES.map(m => m.id);

  // Precomputed icosahedron vertices & edges for reactive3d
  const PHI = (1 + Math.sqrt(5)) / 2;
  const ICO_VERTS = [
    [-1, PHI, 0], [1, PHI, 0], [-1, -PHI, 0], [1, -PHI, 0],
    [0, -1, PHI], [0, 1, PHI], [0, -1, -PHI], [0, 1, -PHI],
    [PHI, 0, -1], [PHI, 0, 1], [-PHI, 0, -1], [-PHI, 0, 1]
  ].map(([x, y, z]) => {
    const len = Math.hypot(x, y, z);
    return [x / len, y / len, z / len];
  });
  const ICO_EDGES = [
    [0, 11], [0, 5], [0, 1], [0, 7], [0, 10],
    [1, 5], [5, 11], [11, 10], [10, 7], [7, 1],
    [3, 9], [3, 4], [3, 2], [3, 6], [3, 8],
    [4, 9], [9, 8], [8, 6], [6, 2], [2, 4],
    [1, 9], [5, 4], [11, 2], [10, 6], [7, 8],
    [0, 1].map(x => x) // filtered below
  ].filter((_, idx) => idx < 25);
  // Complete 30 edges of icosahedron
  const ICO_ALL_EDGES = [];
  for (let i = 0; i < ICO_VERTS.length; i++) {
    for (let j = i + 1; j < ICO_VERTS.length; j++) {
      const d = Math.hypot(
        ICO_VERTS[i][0] - ICO_VERTS[j][0],
        ICO_VERTS[i][1] - ICO_VERTS[j][1],
        ICO_VERTS[i][2] - ICO_VERTS[j][2]
      );
      if (d < 1.2) ICO_ALL_EDGES.push([i, j]);
    }
  }

  function bandEnergy(freq, nyquist, minHz, maxHz) {
    if (!freq.length) return 0;
    const lo = Math.max(0, Math.floor((freq.length * minHz) / nyquist));
    const hi = Math.min(freq.length - 1, Math.ceil((freq.length * maxHz) / nyquist));
    let sum = 0;
    let count = 0;
    for (let i = lo; i <= hi; i++) {
      sum += freq[i];
      count++;
    }
    return count ? sum / (count * 255) : 0;
  }

  function heatColor(norm) {
    const v = Math.min(1, Math.max(0, norm));
    if (v < 0.25) {
      const t = v / 0.25;
      return `rgb(${Math.round(8 + t * 12)},${Math.round(14 + t * 48)},${Math.round(42 + t * 130)})`;
    }
    if (v < 0.6) {
      const t = (v - 0.25) / 0.35;
      return `rgb(${Math.round(20 + t * 35)},${Math.round(62 + t * 160)},${Math.round(172 + t * 45)})`;
    }
    if (v < 0.85) {
      const t = (v - 0.6) / 0.25;
      return `rgb(${Math.round(55 + t * 195)},${Math.round(222 + t * 20)},${Math.round(217 - t * 135)})`;
    }
    const t = (v - 0.85) / 0.15;
    return `rgb(255,${Math.round(242 + t * 13)},${Math.round(82 + t * 170)})`;
  }

  class VisualizerRenderer {
    constructor() {
      this.levels = [];
      this.peaks = [];
      this.vuLeft = 0;
      this.vuRight = 0;
      this.phase = 0;
      this.specCanvas = null;
      this.freqData = null;
      this.timeData = null;
    }

    render(canvas, analyser, style = 'spectrum', sampleRate = 48000, palette = {}) {
      if (!canvas || !analyser) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const binCount = analyser.frequencyBinCount || 128;
      const fftSize = analyser.fftSize || binCount * 2;
      if (!this.freqData || this.freqData.length !== binCount) {
        this.freqData = new Uint8Array(binCount);
      }
      if (!this.timeData || this.timeData.length !== fftSize) {
        this.timeData = new Uint8Array(fftSize);
      }
      analyser.getByteFrequencyData(this.freqData);
      analyser.getByteTimeDomainData(this.timeData);

      const w = canvas.width;
      const h = canvas.height;
      const accent = palette.accent || '#a5adff';
      const teal = palette.teal || '#61daca';
      const ink = palette.ink || '#f1f5f9';
      const muted = palette.muted || '#94a3b8';
      const line = palette.line || '#262e3d';
      const nyquist = (sampleRate || 48000) / 2;

      this.phase += 0.028;

      switch (style) {
        case 'radial':
          this._drawRadial(ctx, w, h, nyquist, accent, teal);
          break;
        case 'waveform':
          this._drawWaveform(ctx, w, h, accent, teal, line);
          break;
        case 'fractal':
          this._drawFractal(ctx, w, h, nyquist, accent, teal);
          break;
        case 'vu':
          this._drawVU(ctx, w, h, accent, teal, ink, muted, line);
          break;
        case 'spectrogram':
          this._drawSpectrogram(ctx, w, h, nyquist);
          break;
        case 'cymatics':
          this._drawCymatics(ctx, w, h, nyquist, accent, teal);
          break;
        case 'reactive3d':
          this._drawReactive3D(ctx, w, h, nyquist, accent, teal);
          break;
        default:
          this._drawSpectrum(ctx, w, h, nyquist, accent, teal);
          break;
      }
    }

    _buckets(count, nyquist) {
      const freq = this.freqData;
      const minHz = 55;
      const maxHz = Math.min(16000, nyquist * 0.9);
      const minBin = Math.max(1, Math.floor((freq.length * minHz) / nyquist));
      const maxBin = Math.max(minBin + count, Math.min(freq.length - 1, Math.floor((freq.length * maxHz) / nyquist)));
      if (this.levels.length !== count) this.levels = Array(count).fill(0);
      if (this.peaks.length !== count) this.peaks = Array(count).fill(0);

      for (let i = 0; i < count; i++) {
        const start = Math.max(1, Math.floor(minBin * Math.pow(maxBin / minBin, i / count)));
        const end = Math.max(start + 1, Math.ceil(minBin * Math.pow(maxBin / minBin, (i + 1) / count)));
        let peak = 0;
        let total = 0;
        let samples = 0;
        for (let bin = start; bin < Math.min(end, freq.length); bin++) {
          peak = Math.max(peak, freq[bin]);
          total += freq[bin];
          samples++;
        }
        const raw = samples ? Math.min(255, Math.max(peak * 0.7, total / samples) * 1.2) : 0;
        const target = raw > 3 ? 0.06 + 0.94 * Math.pow(raw / 255, 0.62) : 0.02;
        const smoothing = target > this.levels[i] ? 0.42 : 0.2;
        this.levels[i] += (target - this.levels[i]) * smoothing;
        this.peaks[i] = Math.max(this.levels[i], this.peaks[i] - 0.012);
      }
    }

    _drawSpectrum(ctx, w, h, nyquist, accent, teal) {
      ctx.clearRect(0, 0, w, h);
      const count = 28;
      this._buckets(count, nyquist);
      const gap = 3;
      const barW = (w - gap * (count - 1)) / count;
      const grad = ctx.createLinearGradient(0, h, 0, 0);
      grad.addColorStop(0, accent);
      grad.addColorStop(1, teal);
      for (let i = 0; i < count; i++) {
        const x = i * (barW + gap);
        const bh = Math.max(2, this.levels[i] * (h - 6));
        ctx.fillStyle = grad;
        ctx.fillRect(x, h - bh, barW, bh);
        const py = h - Math.max(3, this.peaks[i] * (h - 6));
        ctx.fillStyle = teal;
        ctx.fillRect(x, py - 2, barW, 2);
      }
    }

    _drawRadial(ctx, w, h, nyquist, accent, teal) {
      ctx.clearRect(0, 0, w, h);
      const count = 48;
      this._buckets(count, nyquist);
      const cx = w / 2;
      const cy = h / 2;
      const baseR = Math.min(w, h) * 0.24;
      const maxLen = Math.min(w, h) * 0.23;
      const bass = bandEnergy(this.freqData, nyquist, 40, 180);

      ctx.save();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR * (0.9 + bass * 0.22), 0, Math.PI * 2);
      ctx.stroke();

      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 - Math.PI / 2 + this.phase * 0.12;
        const len = Math.max(2, this.levels[i] * maxLen);
        const r0 = baseR + 3;
        const r1 = r0 + len;
        ctx.strokeStyle = i % 2 === 0 ? accent : teal;
        ctx.lineWidth = Math.max(1.5, (Math.min(w, h) * 0.015));
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(angle) * r0, cy + Math.sin(angle) * r0);
        ctx.lineTo(cx + Math.cos(angle) * r1, cy + Math.sin(angle) * r1);
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawWaveform(ctx, w, h, accent, teal, line) {
      ctx.clearRect(0, 0, w, h);
      const td = this.timeData;
      const splitX = w * 0.66;

      // Center baseline
      ctx.strokeStyle = line;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(splitX - 8, h / 2);
      ctx.stroke();

      // Oscilloscope trace
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < td.length; i++) {
        const x = (i / (td.length - 1)) * (splitX - 10);
        const y = ((td[i] - 128) / 128) * (h * 0.42) + h / 2;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Lissajous vectorscope (phase-quadrature) on right
      const lcx = splitX + (w - splitX) / 2;
      const lcy = h / 2;
      const rad = Math.min((w - splitX) * 0.42, h * 0.42);
      const qOffset = Math.max(1, Math.floor(td.length / 8));
      ctx.strokeStyle = teal;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let i = 0; i < td.length; i += 2) {
        const vx = (td[i] - 128) / 128;
        const vy = (td[(i + qOffset) % td.length] - 128) / 128;
        const px = lcx + vx * rad;
        const py = lcy + vy * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    _drawFractal(ctx, w, h, nyquist, accent, teal) {
      ctx.clearRect(0, 0, w, h);
      const bass = bandEnergy(this.freqData, nyquist, 40, 200);
      const mid = bandEnergy(this.freqData, nyquist, 200, 2000);
      const high = bandEnergy(this.freqData, nyquist, 2000, 10000);
      const cx = w / 2;
      const cy = h / 2;
      const maxR = Math.min(w, h) * 0.45;
      const symmetry = 8;

      ctx.save();
      ctx.translate(cx, cy);
      for (let layer = 0; layer < 4; layer++) {
        const r = maxR * (0.3 + layer * 0.21) * (0.85 + bass * 0.35);
        const rot = this.phase * (layer % 2 === 0 ? 0.5 : -0.4) + layer * 0.4;
        ctx.strokeStyle = layer % 2 === 0 ? accent : teal;
        ctx.globalAlpha = 0.85 - layer * 0.14;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let i = 0; i <= 48; i++) {
          const theta = (i / 48) * Math.PI * 2;
          const mod = 1 + (0.2 + mid * 0.45) * Math.sin(theta * symmetry + rot * 2) + high * 0.25 * Math.cos(theta * 3 - rot);
          const px = Math.cos(theta + rot) * r * mod * 0.72;
          const py = Math.sin(theta + rot) * r * mod * 0.72;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawVU(ctx, w, h, accent, teal, ink, muted, line) {
      ctx.clearRect(0, 0, w, h);
      const td = this.timeData;
      let sum = 0;
      let peak = 0;
      for (let i = 0; i < td.length; i++) {
        const s = Math.abs((td[i] - 128) / 128);
        sum += s * s;
        if (s > peak) peak = s;
      }
      const rms = Math.sqrt(sum / Math.max(1, td.length));
      const targetL = Math.min(1, Math.pow(rms * 2.2, 0.75));
      const targetR = Math.min(1, Math.pow(peak * 1.15, 0.8));
      this.vuLeft += (targetL - this.vuLeft) * (targetL > this.vuLeft ? 0.35 : 0.12);
      this.vuRight += (targetR - this.vuRight) * (targetR > this.vuRight ? 0.35 : 0.12);

      const drawMeter = (cx, cy, r, val, label) => {
        const startA = -Math.PI * 0.8;
        const endA = -Math.PI * 0.2;
        ctx.save();
        ctx.strokeStyle = line;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, r, startA, endA);
        ctx.stroke();

        // Red overload zone (+0..+3 dB)
        ctx.strokeStyle = '#f87171';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, cy, r, startA + (endA - startA) * 0.75, endA);
        ctx.stroke();

        // Ticks
        ctx.strokeStyle = muted;
        ctx.lineWidth = 1;
        for (let t = 0; t <= 6; t++) {
          const a = startA + (endA - startA) * (t / 6);
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(a) * (r - 6), cy + Math.sin(a) * (r - 6));
          ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
          ctx.stroke();
        }

        // Needle
        const needleA = startA + (endA - startA) * val;
        ctx.strokeStyle = val > 0.78 ? '#f87171' : (label === 'L' ? accent : teal);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(needleA) * (r - 4), cy + Math.sin(needleA) * (r - 4));
        ctx.stroke();

        ctx.fillStyle = ink;
        ctx.beginPath();
        ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = muted;
        ctx.font = 'bold 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(label, cx, cy - r * 0.32);
        ctx.restore();
      };

      const r = Math.min(w * 0.21, h * 0.82);
      const cy = h * 0.9;
      drawMeter(w * 0.28, cy, r, this.vuLeft, 'L');
      drawMeter(w * 0.72, cy, r, this.vuRight, 'R');
    }

    _drawSpectrogram(ctx, w, h, nyquist) {
      if (!this.specCanvas || this.specCanvas.width !== w || this.specCanvas.height !== h) {
        const off = typeof document !== 'undefined' ? document.createElement('canvas') : null;
        if (off) {
          off.width = w;
          off.height = h;
          this.specCanvas = off;
        }
      }
      const off = this.specCanvas;
      if (!off) {
        this._drawSpectrum(ctx, w, h, nyquist, '#38bdf8', '#facc15');
        return;
      }
      const octx = off.getContext('2d');
      const step = 2;
      octx.drawImage(off, step, 0, w - step, h, 0, 0, w - step, h);
      const rows = Math.min(48, h);
      const rowH = h / rows;
      this._buckets(rows, nyquist);
      for (let i = 0; i < rows; i++) {
        octx.fillStyle = heatColor(this.levels[i]);
        octx.fillRect(w - step, h - (i + 1) * rowH, step, Math.ceil(rowH));
      }
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(off, 0, 0);
    }

    _drawCymatics(ctx, w, h, nyquist, accent, teal) {
      ctx.clearRect(0, 0, w, h);
      const freq = this.freqData;
      let maxBin = 1;
      let maxVal = 0;
      for (let i = 1; i < freq.length; i++) {
        if (freq[i] > maxVal) {
          maxVal = freq[i];
          maxBin = i;
        }
      }
      const domHz = (maxBin * nyquist) / Math.max(1, freq.length);
      const energy = bandEnergy(freq, nyquist, 40, 8000);
      const n = 2 + Math.min(7, Math.floor(domHz / 180));
      const m = n + 1 + Math.round(energy * 3);
      const cols = 48;
      const rows = Math.max(18, Math.round((cols * h) / Math.max(1, w)));
      const cellW = w / cols;
      const cellH = h / rows;

      for (let iy = 0; iy < rows; iy++) {
        const y = (iy / (rows - 1)) * 2 - 1;
        for (let ix = 0; ix < cols; ix++) {
          const x = (ix / (cols - 1)) * 2 - 1;
          const val = Math.cos(n * Math.PI * x + this.phase * 0.25) * Math.cos(m * Math.PI * y)
            - Math.cos(m * Math.PI * x) * Math.cos(n * Math.PI * y - this.phase * 0.25);
          const nodal = Math.max(0, 1 - Math.abs(val) * 3.8);
          if (nodal > 0.15) {
            ctx.fillStyle = (ix + iy) % 2 === 0 ? teal : accent;
            ctx.globalAlpha = nodal * (0.35 + energy * 0.65);
            ctx.fillRect(ix * cellW, iy * cellH, Math.max(1.5, cellW * 0.65), Math.max(1.5, cellH * 0.65));
          }
        }
      }
      ctx.globalAlpha = 1;
    }

    _drawReactive3D(ctx, w, h, nyquist, accent, teal) {
      ctx.clearRect(0, 0, w, h);
      const bass = bandEnergy(this.freqData, nyquist, 40, 180);
      const mid = bandEnergy(this.freqData, nyquist, 180, 2000);
      const high = bandEnergy(this.freqData, nyquist, 2000, 12000);

      const ax = this.phase * 0.7;
      const ay = this.phase * 0.95;
      const cosX = Math.cos(ax), sinX = Math.sin(ax);
      const cosY = Math.cos(ay), sinY = Math.sin(ay);
      const scale = Math.min(w, h) * 0.36;
      const cx = w / 2;
      const cy = h / 2;

      const proj = ICO_VERTS.map(([vx, vy, vz], idx) => {
        const band = idx % 3 === 0 ? bass : idx % 3 === 1 ? mid : high;
        const r = 1 + band * 0.45;
        let x = vx * r;
        let y = vy * r;
        let z = vz * r;
        // Rotate Y
        const x1 = x * cosY - z * sinY;
        const z1 = x * sinY + z * cosY;
        // Rotate X
        const y2 = y * cosX - z1 * sinX;
        const z2 = y * sinX + z1 * cosX;
        const persp = 2.6 / (2.6 - z2 * 0.55);
        return [cx + x1 * scale * persp, cy + y2 * scale * persp, z2];
      });

      ctx.save();
      ctx.lineWidth = 1.4;
      for (const [a, b] of ICO_ALL_EDGES) {
        const pa = proj[a];
        const pb = proj[b];
        const depth = (pa[2] + pb[2]) * 0.5;
        ctx.strokeStyle = depth > 0 ? teal : accent;
        ctx.globalAlpha = 0.35 + Math.max(0, (depth + 1) * 0.32);
        ctx.beginPath();
        ctx.moveTo(pa[0], pa[1]);
        ctx.lineTo(pb[0], pb[1]);
        ctx.stroke();
      }
      ctx.fillStyle = teal;
      for (const [px, py, pz] of proj) {
        ctx.globalAlpha = 0.45 + Math.max(0, (pz + 1) * 0.25);
        ctx.beginPath();
        ctx.arc(px, py, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  const exported = { VisualizerRenderer, MODES, MODE_IDS };
  if (typeof module !== 'undefined' && module.exports) module.exports = exported;
  else root.OnigiriVisualizer = exported;
})(typeof globalThis !== 'undefined' ? globalThis : this);
