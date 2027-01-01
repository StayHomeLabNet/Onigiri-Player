'use strict';

function mountSoundControls(root, initial, {translate, onChange, onLoadIR, onClearIR, onOpenABX, onABToggle, onApplyA4, gearProfiles = {}, onSaveGearProfile, onDeleteGearProfile, isRemote = false}) {
  const sound = OnigiriSound;
  const defaultSettings = sound.settings();
  let current = sound.settings(initial);
  let abBypass = false;
  let selectedPeqIdx = 0;
  const isSafeKey = k => typeof k === 'string' && k.length > 0 && k.length <= 60 && !['__proto__','constructor','prototype'].includes(k);
  const sanitizeProfiles = obj => {
    const clean = {};
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
      for (const [k, v] of Object.entries(obj)) if (isSafeKey(k) && v && typeof v === 'object') clean[k] = v;
    }
    return clean;
  };
  let savedGearProfiles = sanitizeProfiles(gearProfiles);
  let activeGearName = '';

  const create = (tag, className) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    return node;
  };
  const label = (node, ja, en) => () => { node.textContent = translate(ja, en); };

  // Top toolbar (Keep `mode` as the FIRST <select> for compatibility)
  const mode = create('select'), enabled = create('input'), enableText = create('span');
  enabled.type = 'checkbox';
  const enableLabel = create('label', 'sound-enable');
  enableLabel.append(enabled, enableText);
  const direct = create('input'), directText = create('span');
  direct.type = 'checkbox';
  const directLabel = create('label', 'sound-enable');
  directLabel.append(direct, directText);
  const abBtn = create('button', 'sound-action-btn sound-ab-btn');
  abBtn.type = 'button';
  abBtn.setAttribute('aria-pressed', 'false');
  const gainMatchLabel = create('label', 'sound-enable sound-compact-check');
  const gainMatchCheck = create('input'); gainMatchCheck.type = 'checkbox';
  const gainMatchText = create('span');
  gainMatchLabel.append(gainMatchCheck, gainMatchText);
  const abxBtn = create('button', 'sound-action-btn');
  abxBtn.type = 'button';
  const resetFxBtn = create('button', 'sound-action-btn');
  resetFxBtn.type = 'button';

  const options = Object.entries({...sound.presets, custom:{ja:'カスタム', en:'Custom'}})
    .map(([key, item]) => {
      const option = create('option');
      option.value = key;
      mode.append(option);
      return label(option, item.ja, item.en);
    });
  const controls = create('div', 'sound-toolbar');
  const caption = create('span');
  const modeLabel = create('label');
  modeLabel.append(caption, mode);
  const toolActions = create('div', 'sound-tool-actions');
  toolActions.append(enableLabel, directLabel, abBtn, gainMatchLabel);
  if (onOpenABX) toolActions.append(abxBtn);
  toolActions.append(resetFxBtn);
  controls.append(modeLabel, toolActions);

  // Gear / Environment Sound Profiles (Headphones / Earphones / Speakers)
  const gearBar = create('div', 'sound-gear-bar');
  const gearLabel = create('label', 'sound-gear-label');
  const gearTitle = create('span');
  const gearSelect = create('select');
  gearLabel.append(gearTitle, gearSelect);
  const gearSaveBtn = create('button', 'sound-action-btn'); gearSaveBtn.type = 'button';
  const gearDelBtn = create('button', 'sound-action-btn'); gearDelBtn.type = 'button';
  gearBar.append(gearLabel, gearSaveBtn, gearDelBtn);

  function renderGearSelect() {
    const names = Object.keys(savedGearProfiles || {});
    gearSelect.replaceChildren();
    const emptyOpt = create('option');
    emptyOpt.value = '';
    emptyOpt.textContent = translate('機器・環境プロファイル (未選択)', 'Gear / Env profile (None)');
    gearSelect.append(emptyOpt);
    for (const name of names) {
      const opt = create('option');
      opt.value = name;
      opt.textContent = name;
      gearSelect.append(opt);
    }
    gearSelect.value = activeGearName && Object.hasOwn(savedGearProfiles, activeGearName) ? activeGearName : '';
    gearDelBtn.disabled = !gearSelect.value;
  }
  gearSelect.onchange = () => {
    const name = gearSelect.value;
    activeGearName = isSafeKey(name) && Object.hasOwn(savedGearProfiles, name) ? name : '';
    gearDelBtn.disabled = !activeGearName;
    if (activeGearName) {
      const entry = savedGearProfiles[activeGearName];
      const next = sound.settings(entry.sound || entry);
      abBypass = false;
      current = next;
      render();
      emitCurrent();
    }
  };
  gearSaveBtn.onclick = () => {
    const overlay = create('div', 'sound-modal-overlay');
    const card = create('div', 'sound-modal-card');
    const title = create('h4'); title.textContent = translate('機器・環境プロファイルを保存', 'Save Gear / Environment Profile');
    const desc = create('p', 'sound-modal-desc');
    desc.textContent = translate('イヤホン・ヘッドホン・スピーカー等の名前を付けて現在の音響設定を保存します（再生速度などは変更されません）。', 'Save current sound settings under a headphone, earphone, or speaker name (does not alter playback speed).');
    const input = create('input'); input.type = 'text'; input.value = activeGearName || '';
    input.placeholder = translate('例: AirPods Pro 2 / HD 650 / デスクスピーカー', 'e.g. AirPods Pro 2 / HD 650 / Desk Speakers');
    const actions = create('div', 'sound-peq-toolbar');
    const okBtn = create('button', 'sound-action-btn'); okBtn.type = 'button'; okBtn.textContent = translate('保存', 'Save');
    const cancelBtn = create('button', 'sound-action-btn'); cancelBtn.type = 'button'; cancelBtn.textContent = translate('キャンセル', 'Cancel');
    actions.append(okBtn, cancelBtn);
    card.append(title, desc, input, actions);
    overlay.append(card);
    document.body.append(overlay);
    input.focus();
    const closeModal = () => overlay.remove();
    overlay.onclick = e => { if (e.target === overlay) closeModal(); };
    const submit = () => {
      const name = (input.value || '').trim().slice(0, 60);
      if (!isSafeKey(name)) return;
      savedGearProfiles[name] = {sound: sound.settings(current)};
      activeGearName = name;
      renderGearSelect();
      if (onSaveGearProfile) onSaveGearProfile(name, savedGearProfiles[name], {...savedGearProfiles});
      closeModal();
    };
    okBtn.onclick = submit;
    cancelBtn.onclick = closeModal;
    input.onkeydown = e => {
      if (e.key === 'Enter') { e.preventDefault(); submit(); }
      else if (e.key === 'Escape') closeModal();
    };
  };
  gearDelBtn.onclick = () => {
    const name = gearSelect.value;
    if (!isSafeKey(name) || !Object.hasOwn(savedGearProfiles, name)) return;
    delete savedGearProfiles[name];
    if (activeGearName === name) activeGearName = '';
    renderGearSelect();
    if (onDeleteGearProfile) onDeleteGearProfile(name, {...savedGearProfiles});
  };

  // Signal Path Inspector & Precision Meters
  const telemetryBox = create('details', 'sound-extra-group sound-telemetry-group');
  const telemetrySummary = create('summary');
  const signalPathEl = create('div', 'signal-path-chain');
  const meterGrid = create('div', 'sound-meter-grid');
  const makeMeter = (titleText) => {
    const cell = create('div', 'sound-meter-cell');
    const lbl = create('span', 'sound-meter-label'); lbl.textContent = titleText;
    const val = create('output', 'sound-meter-val'); val.textContent = '—';
    cell.append(lbl, val);
    meterGrid.append(cell);
    return val;
  };
  const mLufsM = makeMeter('LUFS-M');
  const mLufsI = makeMeter('LUFS-I');
  const mTruePeak = makeMeter('True Peak');
  const mCrest = makeMeter('DR / Crest');
  const mCorr = makeMeter('Phase L/R');
  const gonioCanvas = create('canvas', 'sound-goniometer');
  gonioCanvas.width = 76; gonioCanvas.height = 76;
  const meterWrap = create('div', 'sound-meter-wrap');
  meterWrap.append(meterGrid, gonioCanvas);
  telemetryBox.append(telemetrySummary, signalPathEl, meterWrap);

  // 10-band Graphic EQ
  const bands = create('div', 'sound-bands');
  const format = (value, unit = '') => (value > 0 ? '+' : '') + Number(value) + unit;
  const bandInputs = sound.frequencies.map((hz, index) => {
    const fader = create('label', 'sound-band'), input = create('input'), amount = create('output'), frequency = create('span');
    input.type = 'range';
    input.min = -12; input.max = 12; input.step = .5;
    input.setAttribute('aria-label', hz + ' Hz');
    frequency.textContent = hz < 1000 ? String(hz) : (hz / 1000) + 'k';
    fader.append(amount, input, frequency);
    bands.append(fader);
    input.oninput = () => {
      const next = sound.bandValues(current).slice();
      next[index] = Number(input.value);
      update({mode:'custom', customBands:next});
    };
    input.ondblclick = () => {
      const next = sound.bandValues(current).slice();
      next[index] = 0;
      update({mode:'custom', customBands:next});
    };
    return {input, amount};
  });

  // Parametric EQ (PEQ) + Interactive Graph + AutoEQ Importer
  const peqDetails = create('details', 'sound-extra-group sound-peq-group');
  const peqSummary = create('summary');
  const peqTopRow = create('div', 'sound-peq-toolbar');
  const peqEnableLabel = create('label', 'sound-enable');
  const peqEnableCheck = create('input'); peqEnableCheck.type = 'checkbox';
  const peqEnableText = create('span');
  peqEnableLabel.append(peqEnableCheck, peqEnableText);
  const peqLinLabel = create('label', 'sound-enable');
  const peqLinCheck = create('input'); peqLinCheck.type = 'checkbox';
  const peqLinText = create('span');
  peqLinLabel.append(peqLinCheck, peqLinText);
  const peqAddBtn = create('button', 'sound-action-btn'); peqAddBtn.type = 'button';
  const peqAutoEqBtn = create('button', 'sound-action-btn'); peqAutoEqBtn.type = 'button';
  const peqAutoEqFile = create('input'); peqAutoEqFile.type = 'file'; peqAutoEqFile.accept = '.txt'; peqAutoEqFile.hidden = true;
  const peqClearBtn = create('button', 'sound-action-btn'); peqClearBtn.type = 'button';
  peqTopRow.append(peqEnableLabel, peqLinLabel, peqAddBtn, peqAutoEqBtn, peqAutoEqFile, peqClearBtn);

  // Built-in AutoEQ Headphone Database picker
  const hpRow = create('div', 'sound-peq-toolbar sound-hp-row');
  const hpSearch = create('input'); hpSearch.type = 'search'; hpSearch.className = 'sound-hp-search';
  const hpSelect = create('select'); hpSelect.className = 'sound-hp-select';
  const hpApplyBtn = create('button', 'sound-action-btn'); hpApplyBtn.type = 'button';
  hpRow.append(hpSearch, hpSelect, hpApplyBtn);
  const renderHpOptions = () => {
    const q = (hpSearch.value || '').trim().toLowerCase();
    const prev = hpSelect.value;
    hpSelect.replaceChildren();
    const list = (sound.headphonePresets || []).filter(h => !q || `${h.brand} ${h.name} ${h.type}`.toLowerCase().includes(q));
    for (const h of list) {
      const opt = create('option');
      opt.value = h.id;
      opt.textContent = `${h.brand} ${h.name} (${h.type})`;
      hpSelect.append(opt);
    }
    if (prev && list.some(h => h.id === prev)) hpSelect.value = prev;
    else if (current?.headphonePreset && list.some(h => h.id === current.headphonePreset)) hpSelect.value = current.headphonePreset;
  };
  renderHpOptions();
  hpSearch.oninput = renderHpOptions;
  hpApplyBtn.onclick = () => {
    const preset = (sound.headphonePresets || []).find(h => h.id === hpSelect.value);
    if (!preset) return;
    selectedPeqIdx = 0;
    update({
      headphonePreset:preset.id,
      peqEnabled:true,
      peqPreamp:preset.preamp,
      peqBands:preset.bands.map(b => sound.normalizePeqBand({enabled:true, type:b.type || 'peaking', freq:b.freq, gain:b.gain, q:b.q, channel:'stereo'}))
    });
  };

  const peqCanvas = create('canvas', 'sound-peq-canvas');
  peqCanvas.width = 460; peqCanvas.height = 150;
  const peqColHead = create('div', 'sound-peq-head');
  peqColHead.innerHTML = '<span>ON</span><span>Type</span><span>Hz</span><span>dB</span><span>Q</span><span>Ch</span><span>Dyn</span><span></span>';
  const peqBandList = create('div', 'sound-peq-list');
  const peqQuickBar = create('div', 'sound-peq-quick');
  const peqQuickLabel = create('span', 'sound-peq-quick-lbl');
  const peqQuickGain = create('input'); peqQuickGain.type = 'range'; peqQuickGain.min = -15; peqQuickGain.max = 15; peqQuickGain.step = 0.5;
  const peqQuickGainOut = create('output');
  peqQuickBar.append(peqQuickLabel, peqQuickGain, peqQuickGainOut);
  peqQuickGain.oninput = () => {
    const arr = (current.peqBands || []).slice();
    if (!arr[selectedPeqIdx]) return;
    arr[selectedPeqIdx] = sound.normalizePeqBand({...arr[selectedPeqIdx], gain:Number(peqQuickGain.value)});
    update({peqEnabled:true, peqBands:arr});
  };
  peqQuickGain.ondblclick = () => {
    const arr = (current.peqBands || []).slice();
    if (!arr[selectedPeqIdx]) return;
    arr[selectedPeqIdx] = sound.normalizePeqBand({...arr[selectedPeqIdx], gain:0});
    update({peqBands:arr});
  };
  peqDetails.append(peqSummary, peqTopRow, hpRow, peqCanvas, peqQuickBar, peqColHead, peqBandList);

  // Personal Hearing Calibration (Audiogram EQ)
  const hearDetails = create('details', 'sound-extra-group sound-hear-group');
  const hearSummary = create('summary');
  const hearTopRow = create('div', 'sound-peq-toolbar');
  const hearEnableLabel = create('label', 'sound-enable');
  const hearEnableCheck = create('input'); hearEnableCheck.type = 'checkbox';
  const hearEnableText = create('span');
  hearEnableLabel.append(hearEnableCheck, hearEnableText);
  const hearTestBtn = create('button', 'sound-action-btn'); hearTestBtn.type = 'button';
  const hearResetBtn = create('button', 'sound-action-btn'); hearResetBtn.type = 'button';
  hearTopRow.append(hearEnableLabel, hearTestBtn, hearResetBtn);
  const hearGrid = create('div', 'sound-hear-grid');
  const hearInputs = {left:[], right:[], outL:[], outR:[]};
  (sound.hearingFreqs || [250,500,1000,2000,4000,8000]).forEach((hz, idx) => {
    const col = create('div', 'sound-hear-col');
    const lbl = create('span', 'sound-hear-freq');
    lbl.textContent = hz < 1000 ? `${hz}Hz` : `${hz/1000}k`;
    const rowL = create('label', 'sound-hear-row');
    const tagL = create('span', 'sound-hear-ch'); tagL.textContent = 'L';
    const inL = create('input'); inL.type = 'range'; inL.min = -12; inL.max = 12; inL.step = 0.5; inL.title = `L ${hz}Hz`;
    const outL = create('output', 'sound-hear-out'); outL.textContent = '0';
    rowL.append(tagL, inL, outL);
    const rowR = create('label', 'sound-hear-row');
    const tagR = create('span', 'sound-hear-ch'); tagR.textContent = 'R';
    const inR = create('input'); inR.type = 'range'; inR.min = -12; inR.max = 12; inR.step = 0.5; inR.title = `R ${hz}Hz`;
    const outR = create('output', 'sound-hear-out'); outR.textContent = '0';
    rowR.append(tagR, inR, outR);
    inL.oninput = () => {
      const next = (current.hearingLeft || [0,0,0,0,0,0]).slice();
      next[idx] = Number(inL.value);
      update({hearingCalEnabled:true, hearingLeft:next});
    };
    inL.ondblclick = () => {
      const next = (current.hearingLeft || [0,0,0,0,0,0]).slice();
      next[idx] = 0;
      update({hearingLeft:next});
    };
    inR.oninput = () => {
      const next = (current.hearingRight || [0,0,0,0,0,0]).slice();
      next[idx] = Number(inR.value);
      update({hearingCalEnabled:true, hearingRight:next});
    };
    inR.ondblclick = () => {
      const next = (current.hearingRight || [0,0,0,0,0,0]).slice();
      next[idx] = 0;
      update({hearingRight:next});
    };
    hearInputs.left.push(inL); hearInputs.right.push(inR);
    hearInputs.outL.push(outL); hearInputs.outR.push(outR);
    col.append(lbl, rowL, rowR);
    hearGrid.append(col);
  });
  hearDetails.append(hearSummary, hearTopRow, hearGrid);
  hearEnableCheck.onchange = () => update({hearingCalEnabled:hearEnableCheck.checked});
  hearResetBtn.onclick = () => update({hearingCalEnabled:false, hearingLeft:[0,0,0,0,0,0], hearingRight:[0,0,0,0,0,0]});
  hearTestBtn.onclick = () => openHearingTestModal();

  function openHearingTestModal() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    let osc = null, gain = null, pan = null;
    const freqs = sound.hearingFreqs || [250,500,1000,2000,4000,8000];
    const thresholds = {left:new Array(freqs.length).fill(-45), right:new Array(freqs.length).fill(-45)};
    let ear = 'left', fIdx = 0;

    const overlay = create('div', 'sound-modal-overlay');
    const card = create('div', 'sound-modal-card');
    const title = create('h4'); title.textContent = translate('左右別・簡易聴力キャリブレーション', 'L/R Personal Hearing Calibration');
    const desc = create('p', 'sound-modal-desc');
    desc.textContent = translate('各耳・各周波数で「かすかに聴こえる」最小音量に合わせてください。', 'Adjust each ear & frequency to the quietest level you can barely hear.');
    const stepInfo = create('div', 'sound-modal-step');
    const earRow = create('div', 'sound-peq-toolbar');
    const earLBtn = create('button', 'sound-action-btn'); earLBtn.type = 'button'; earLBtn.textContent = translate('左耳 (L)', 'Left (L)');
    const earRBtn = create('button', 'sound-action-btn'); earRBtn.type = 'button'; earRBtn.textContent = translate('右耳 (R)', 'Right (R)');
    const toneBtn = create('button', 'sound-action-btn'); toneBtn.type = 'button'; toneBtn.textContent = translate('テスト音 再生/停止', 'Play / Stop Tone');
    earRow.append(earLBtn, earRBtn, toneBtn);
    const freqRow = create('div', 'sound-peq-toolbar');
    const freqBtns = freqs.map((hz, i) => {
      const b = create('button', 'sound-action-btn'); b.type = 'button';
      b.textContent = hz < 1000 ? `${hz}Hz` : `${hz/1000}kHz`;
      b.onclick = () => { fIdx = i; syncModal(); };
      freqRow.append(b);
      return b;
    });
    const slider = create('input'); slider.type = 'range'; slider.min = -75; slider.max = -10; slider.step = 1;
    const dbOut = create('output');
    const actions = create('div', 'sound-peq-toolbar');
    const applyBtn = create('button', 'sound-action-btn'); applyBtn.type = 'button'; applyBtn.textContent = translate('補正カーブを適用', 'Apply Calibration');
    const closeBtn = create('button', 'sound-action-btn'); closeBtn.type = 'button'; closeBtn.textContent = translate('閉じる', 'Close');
    actions.append(applyBtn, closeBtn);
    card.append(title, desc, earRow, freqRow, stepInfo, slider, dbOut, actions);
    overlay.append(card);
    document.body.append(overlay);

    const stopTone = () => { try { osc?.stop(); } catch {} try { osc?.disconnect(); } catch {} osc = null; };
    const startTone = () => {
      stopTone();
      ctx.resume().catch(() => {});
      osc = ctx.createOscillator();
      gain = ctx.createGain();
      pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      osc.type = 'sine';
      osc.frequency.value = freqs[fIdx];
      gain.gain.value = Math.pow(10, thresholds[ear][fIdx] / 20);
      if (pan) {
        pan.pan.value = ear === 'left' ? -1 : 1;
        osc.connect(gain).connect(pan).connect(ctx.destination);
      } else {
        osc.connect(gain).connect(ctx.destination);
      }
      osc.start();
    };
    const syncModal = () => {
      earLBtn.setAttribute('aria-pressed', String(ear === 'left'));
      earRBtn.setAttribute('aria-pressed', String(ear === 'right'));
      freqBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(i === fIdx)));
      const val = thresholds[ear][fIdx];
      slider.value = val;
      dbOut.textContent = `${val} dBFS`;
      stepInfo.textContent = `${ear === 'left' ? 'L' : 'R'} · ${freqs[fIdx]} Hz`;
      if (osc) {
        osc.frequency.setValueAtTime(freqs[fIdx], ctx.currentTime);
        gain.gain.setTargetAtTime(Math.pow(10, val / 20), ctx.currentTime, 0.02);
        if (pan) pan.pan.setTargetAtTime(ear === 'left' ? -1 : 1, ctx.currentTime, 0.02);
      }
    };
    earLBtn.onclick = () => { ear = 'left'; syncModal(); };
    earRBtn.onclick = () => { ear = 'right'; syncModal(); };
    toneBtn.onclick = () => { if (osc) stopTone(); else startTone(); };
    slider.oninput = () => {
      thresholds[ear][fIdx] = Number(slider.value);
      syncModal();
    };
    const closeHearingModal = () => {
      document.removeEventListener('keydown', onKey);
      stopTone();
      ctx.close().catch(() => {});
      overlay.remove();
    };
    const onKey = e => { if (e.key === 'Escape') closeHearingModal(); };
    document.addEventListener('keydown', onKey);
    overlay.onclick = e => { if (e.target === overlay) closeHearingModal(); };
    applyBtn.onclick = () => {
      const ref = Math.min(...thresholds.left, ...thresholds.right);
      const toComp = arr => arr.map(v => Math.max(-12, Math.min(12, Number(((v - ref) * 0.5).toFixed(1)))));
      update({hearingCalEnabled:true, hearingLeft:toComp(thresholds.left), hearingRight:toComp(thresholds.right)});
      closeHearingModal();
    };
    closeBtn.onclick = closeHearingModal;
    syncModal();
  }

  const hzToX = (hz, w) => (Math.log10(Math.max(20, Math.min(20000, hz)) / 20) / Math.log10(1000)) * w;
  const xToHz = (x, w) => Math.round(20 * Math.pow(1000, Math.max(0, Math.min(1, x / w))));
  const dbToY = (db, h) => h * 0.5 - (db / 18) * (h * 0.45);
  const yToDb = (y, h) => Math.round(Math.max(-15, Math.min(15, ((h * 0.5 - y) / (h * 0.45)) * 18)) * 2) / 2;

  function drawPeqGraph(preBins = null, postBins = null, sampleRate = 48000) {
    const ctx = typeof peqCanvas.getContext === 'function' ? peqCanvas.getContext('2d') : null;
    if (!ctx) return;
    const w = peqCanvas.width, h = peqCanvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(10, 14, 24, 0.72)';
    ctx.fillRect(0, 0, w, h);

    // Grid lines
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    for (const f of [30, 60, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]) {
      const x = hzToX(f, w);
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (const db of [-12, -6, 0, 6, 12]) {
      const y = dbToY(db, h);
      ctx.strokeStyle = db === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.08)';
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }

    // Pre/Post FFT Spectrum overlay
    const drawSpec = (bins, color) => {
      if (!bins?.length) return;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      const binHz = (sampleRate * 0.5) / bins.length;
      for (let px = 0; px < w; px += 2) {
        const hz = xToHz(px, w);
        const idx = Math.min(bins.length - 1, Math.max(0, Math.round(hz / binHz)));
        const norm = bins[idx] / 255;
        const y = h - norm * (h * 0.85);
        if (px === 0) ctx.moveTo(px, y); else ctx.lineTo(px, y);
      }
      ctx.stroke();
    };
    drawSpec(preBins, 'rgba(148, 163, 184, 0.35)');
    drawSpec(postBins, 'rgba(45, 212, 191, 0.55)');

    // PEQ curve
    const pts = [];
    for (let px = 0; px <= w; px += 3) pts.push(xToHz(px, w));
    const resp = current.peqEnabled ? sound.peqResponseAt(pts, current.peqBands, sampleRate) : pts.map(() => 0);
    ctx.strokeStyle = current.peqEnabled ? '#818cf8' : 'rgba(148,163,184,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const x = (i / (pts.length - 1)) * w;
      const y = dbToY(resp[i] + (current.peqEnabled ? (current.peqPreamp || 0) : 0), h);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Band nodes
    (current.peqBands || []).forEach((b, i) => {
      if (!b) return;
      const x = hzToX(b.freq, w), y = dbToY(b.gain, h);
      ctx.beginPath();
      ctx.arc(x, y, i === selectedPeqIdx ? 6 : 4.5, 0, Math.PI * 2);
      ctx.fillStyle = b.enabled === false ? '#64748b' : (i === selectedPeqIdx ? '#f472b6' : '#38bdf8');
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });
  }

  let draggingPeq = false;
  peqCanvas.onpointerdown = e => {
    const rect = peqCanvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (peqCanvas.width / rect.width);
    const y = (e.clientY - rect.top) * (peqCanvas.height / rect.height);
    const bandsArr = current.peqBands || [];
    let hit = -1, bestDist = 18;
    bandsArr.forEach((b, i) => {
      const bx = hzToX(b.freq, peqCanvas.width), by = dbToY(b.gain, peqCanvas.height);
      const d = Math.hypot(x - bx, y - by);
      if (d < bestDist) { bestDist = d; hit = i; }
    });
    if (hit >= 0) {
      selectedPeqIdx = hit;
      draggingPeq = true;
      peqCanvas.setPointerCapture(e.pointerId);
      drawPeqGraph();
    } else if (bandsArr.length < 16) {
      const freq = xToHz(x, peqCanvas.width);
      const gain = yToDb(y, peqCanvas.height);
      const next = [...bandsArr, sound.normalizePeqBand({enabled:true, type:'peaking', freq, gain, q:1.41, channel:'stereo'})];
      selectedPeqIdx = next.length - 1;
      draggingPeq = true;
      peqCanvas.setPointerCapture(e.pointerId);
      update({peqEnabled:true, peqBands:next});
    }
  };
  peqCanvas.onpointermove = e => {
    if (!draggingPeq) return;
    const rect = peqCanvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (peqCanvas.width / rect.width);
    const y = (e.clientY - rect.top) * (peqCanvas.height / rect.height);
    const bandsArr = (current.peqBands || []).slice();
    if (!bandsArr[selectedPeqIdx]) return;
    bandsArr[selectedPeqIdx] = sound.normalizePeqBand({
      ...bandsArr[selectedPeqIdx],
      freq:xToHz(x, peqCanvas.width),
      gain:yToDb(y, peqCanvas.height)
    });
    update({peqBands:bandsArr});
  };
  peqCanvas.onpointerup = () => { draggingPeq = false; };

  function renderPeqList() {
    const bandsArr = current.peqBands || [];
    peqColHead.hidden = bandsArr.length === 0;
    peqQuickBar.hidden = bandsArr.length === 0;
    if (bandsArr[selectedPeqIdx]) {
      const sb = bandsArr[selectedPeqIdx];
      peqQuickLabel.textContent = `#${selectedPeqIdx + 1} (${Math.round(sb.freq)}Hz)`;
      peqQuickGain.value = sb.gain;
      peqQuickGainOut.textContent = (sb.gain > 0 ? '+' : '') + sb.gain + ' dB';
    }
    peqBandList.replaceChildren();
    bandsArr.forEach((b, idx) => {
      const row = create('div', 'sound-peq-row' + (idx === selectedPeqIdx ? ' is-selected' : ''));
      const en = create('input'); en.type = 'checkbox'; en.checked = b.enabled !== false;
      en.onchange = () => {
        const next = current.peqBands.slice();
        next[idx] = {...b, enabled:en.checked};
        update({peqBands:next});
      };
      const typeSel = create('select');
      for (const t of sound.peqTypes) {
        const opt = create('option'); opt.value = t; opt.textContent = t.toUpperCase(); typeSel.append(opt);
      }
      typeSel.value = b.type;
      typeSel.onchange = () => {
        const next = current.peqBands.slice();
        next[idx] = {...b, type:typeSel.value};
        update({peqBands:next});
      };
      const fIn = create('input'); fIn.type = 'number'; fIn.min = 20; fIn.max = 20000; fIn.step = 1; fIn.value = Math.round(b.freq);
      fIn.title = 'Hz';
      fIn.onchange = () => {
        const next = current.peqBands.slice();
        next[idx] = sound.normalizePeqBand({...b, freq:Number(fIn.value)});
        update({peqBands:next});
      };
      const gIn = create('input'); gIn.type = 'number'; gIn.min = -15; gIn.max = 15; gIn.step = 0.5; gIn.value = b.gain;
      gIn.title = 'dB';
      gIn.onchange = () => {
        const next = current.peqBands.slice();
        next[idx] = sound.normalizePeqBand({...b, gain:Number(gIn.value)});
        update({peqBands:next});
      };
      const qIn = create('input'); qIn.type = 'number'; qIn.min = 0.1; qIn.max = 18; qIn.step = 0.1; qIn.value = b.q;
      qIn.title = 'Q';
      qIn.onchange = () => {
        const next = current.peqBands.slice();
        next[idx] = sound.normalizePeqBand({...b, q:Number(qIn.value)});
        update({peqBands:next});
      };
      const chSel = create('select');
      for (const c of sound.peqChannels) {
        const opt = create('option'); opt.value = c; opt.textContent = c.toUpperCase(); chSel.append(opt);
      }
      chSel.value = b.channel || 'stereo';
      chSel.onchange = () => {
        const next = current.peqBands.slice();
        next[idx] = {...b, channel:chSel.value};
        update({peqBands:next});
      };
      const dynLabel = create('label', 'sound-peq-dyn');
      const dynCheck = create('input'); dynCheck.type = 'checkbox'; dynCheck.checked = Boolean(b.dynamic);
      const dynTxt = create('span'); dynTxt.textContent = 'Dyn';
      dynLabel.append(dynCheck, dynTxt);
      dynCheck.onchange = () => {
        const next = current.peqBands.slice();
        next[idx] = sound.normalizePeqBand({...b, dynamic:dynCheck.checked, dynRange:b.dynRange || -3});
        update({peqBands:next});
      };
      const del = create('button', 'sound-action-btn'); del.type = 'button'; del.textContent = '×';
      del.onclick = () => {
        const next = current.peqBands.filter((_, i) => i !== idx);
        selectedPeqIdx = Math.max(0, Math.min(selectedPeqIdx, next.length - 1));
        update({peqBands:next});
      };
      row.append(en, typeSel, fIn, gIn, qIn, chSel, dynLabel, del);
      if (b.dynamic) {
        const sub = create('div', 'sound-peq-dyn-sub');
        const thrLbl = create('label');
        const thrTxt = create('span'); thrTxt.textContent = 'Thresh';
        const thrIn = create('input'); thrIn.type = 'number'; thrIn.min = -60; thrIn.max = 0; thrIn.step = 1; thrIn.value = b.dynThreshold ?? -18;
        thrIn.onchange = () => {
          const next = current.peqBands.slice();
          next[idx] = sound.normalizePeqBand({...b, dynThreshold:Number(thrIn.value)});
          update({peqBands:next});
        };
        thrLbl.append(thrTxt, thrIn);
        const rngLbl = create('label');
        const rngTxt = create('span'); rngTxt.textContent = 'Range';
        const rngIn = create('input'); rngIn.type = 'number'; rngIn.min = -12; rngIn.max = 12; rngIn.step = 0.5; rngIn.value = b.dynRange ?? -3;
        rngIn.onchange = () => {
          const next = current.peqBands.slice();
          next[idx] = sound.normalizePeqBand({...b, dynRange:Number(rngIn.value)});
          update({peqBands:next});
        };
        rngLbl.append(rngTxt, rngIn);
        sub.append(thrLbl, rngLbl);
        row.append(sub);
      }
      row.onclick = () => { selectedPeqIdx = idx; renderPeqList(); drawPeqGraph(); };
      peqBandList.append(row);
    });
  }

  peqEnableCheck.onchange = () => update({peqEnabled:peqEnableCheck.checked});
  peqLinCheck.onchange = () => update({peqLinearPhase:peqLinCheck.checked});
  peqAddBtn.onclick = () => {
    const list = (current.peqBands || []).slice();
    if (list.length >= 16) return;
    list.push(sound.normalizePeqBand({enabled:true, type:'peaking', freq:1000, gain:0, q:1.41, channel:'stereo'}));
    selectedPeqIdx = list.length - 1;
    update({peqEnabled:true, peqBands:list});
  };
  peqAutoEqBtn.onclick = () => peqAutoEqFile.click();
  peqAutoEqFile.onchange = async () => {
    const file = peqAutoEqFile.files?.[0];
    peqAutoEqFile.value = '';
    if (!file) return;
    const text = await file.text();
    const parsed = sound.parseAutoEQ(text);
    if (parsed.bands.length) {
      selectedPeqIdx = 0;
      update({headphonePreset:'', peqEnabled:true, peqPreamp:parsed.preampDb, peqBands:parsed.bands});
    }
  };
  peqClearBtn.onclick = () => { selectedPeqIdx = 0; update({headphonePreset:'', peqEnabled:false, peqPreamp:0, peqBands:[]}); };

  // Effect presets
  const fxPresetBar = create('div', 'sound-fx-preset-row');
  const fxPresetLabel = create('label');
  const fxPresetTitle = create('span');
  const fxPresetSelect = create('select');
  const fxPresetTranslations = [label(fxPresetTitle, 'エフェクトプリセット', 'Effect preset')];
  const customOpt = create('option');
  customOpt.value = '';
  fxPresetSelect.append(customOpt);
  fxPresetTranslations.push(label(customOpt, '手動設定 / カスタム', 'Manual / Custom'));
  for (const [key, item] of Object.entries(sound.effectPresets || {})) {
    const opt = create('option');
    opt.value = key;
    fxPresetSelect.append(opt);
    fxPresetTranslations.push(label(opt, item.ja, item.en));
  }
  fxPresetLabel.append(fxPresetTitle, fxPresetSelect);
  fxPresetBar.append(fxPresetLabel);

  const makeControlList = (specs, container) => specs.map(([key, jp, en, values, kind]) => {
    const wrapper = create('label'), title = create('span'), output = create('output');
    const choices = Array.isArray(values?.[0]), isBool = kind === 'bool';
    const input = create(choices ? 'select' : 'input');
    const trans = [label(title, jp, en)];
    if (choices) {
      for (const [id, ja, enText] of values) {
        const item = create('option');
        item.value = id; input.append(item); trans.push(label(item, ja, enText));
      }
    } else if (isBool) {
      input.type = 'checkbox';
      wrapper.className = 'sound-toggle-item';
    } else {
      input.type = 'range';
      [input.min, input.max, input.step] = values;
    }
    if (isBool) wrapper.append(input, title);
    else {
      wrapper.append(title, input);
      if (!choices) wrapper.append(output);
    }
    container.append(wrapper);
    input.oninput = () => {
      if (isBool) update({[key]:input.checked});
      else if (kind === 'str') update({[key]:input.value});
      else update({[key]:Number(input.value)});
    };
    if (!choices && !isBool) {
      input.title = translate('ダブルクリックで初期化', 'Double-click to reset');
      input.ondblclick = () => update({[key]:defaultSettings[key]});
    }
    return {key, input, output, choices, isBool, kind, translate:trans};
  });

  const formatEffectValue = (key, val) => {
    if (key === 'balance') return val === 0 ? 'C' : (val < 0 ? 'L' + Math.abs(val) : 'R' + val);
    if (key === 'centerFocus') return (val > 0 ? '+' : '') + val + '%';
    if (key === 'crossfeedAngle') return val + '°';
    if (key === 'crossfeedCutoff' || key === 'bassMonoFreq' || key === 'resonatorFreq') return val + ' Hz';
    if (key === 'limiterCeiling') return Number(val).toFixed(1) + ' dBTP';
    if (key === 'irPreDelay') return val + ' ms';
    if (key === 'lrDelayMs') return (val > 0 ? '+' : '') + Number(val).toFixed(2) + ' ms';
    if (key === 'headCircumference') return val + ' cm';
    if (key === 'speakerDistance') return Number(val).toFixed(1) + ' m';
    if (key === 'multibandLow' || key === 'multibandMid' || key === 'multibandHigh' || key === 'transientAttack' || key === 'transientSustain') return (val > 0 ? '+' : '') + val + '%';
    return val + '%';
  };

  // Spatial & FX organized into 4 focused groups with inline ON/OFF toggles
  const spatialBasicDetails = create('details', 'sound-extra-group');
  spatialBasicDetails.open = true;
  const spatialBasicSummary = create('summary');
  const accents = create('div', 'sound-effects');
  spatialBasicDetails.append(spatialBasicSummary, accents);

  const coreControls = makeControlList([
    ['lowCut','ローカット','Low cut',[[0,'オフ','Off'],...[30,45,60,80,100,150,200,300].map(hz => [hz, hz+' Hz', hz+' Hz'])]],
    ['highCut','ハイカット','High cut',[[0,'オフ','Off'],...[16000,12000,10000,8000,6000,4000].map(hz => [hz, hz+' Hz', hz+' Hz'])]],
    ['bassBoost','バスブースト','Bass boost',[0,100,1]],
    ['clearVoice','クリアボイス','Clear voice',[0,100,1]],
    ['reverb','残響','Reverb',[0,50,1]],
    ['reverbType','残響タイプ','Reverb type',[['room','ルーム','Room'],['hall','ホール','Hall'],['ambient','アンビエント','Ambient']],'str'],
    ['earlyReflections','初期反射','Early reflections',[0,100,1]],
    ['width','ステレオ幅','Stereo width',[0,150,1]],
    ['exciter','高域補完','High-freq exciter',[0,100,1]],
    ['crossfeed','クロスフィード','Crossfeed',[0,100,1]],
    ['crossfeedModel','クロスフィード方式','Crossfeed model',[['standard','標準','Standard'],['bs2b','BS2B','BS2B'],['meier','Jan Meier','Jan Meier'],['chumoy','Chu Moy','Chu Moy']],'str'],
    ['crossfeedMode','クロスフィード距離','Crossfeed distance',[['close','近い','Close'],['studio','標準','Studio'],['wide','広い','Wide']],'str'],
    ['crossfeedAngle','スピーカー角度','Speaker angle',[30,60,1]],
    ['crossfeedCutoff','クロスフィード帯域','Crossfeed cutoff',[400,1500,50]],
    ['virtualRoom','仮想リスニングルーム','Virtual room',[['off','オフ','Off'],['nearfield','ニアフィールド','Nearfield'],['studio','スタジオ','Studio'],['large','大型スピーカー','Large floorstanding']],'str'],
    ['headCircumference','頭囲 (ITD精密計算)','Head circumference',[48,66,0.5]],
    ['speakerDistance','スピーカー距離','Speaker distance',[0.5,5.0,0.1]],
    ['roomAbsorption','壁吸音率','Room absorption',[0,100,1]]
  ], accents);

  const dynDetails = create('details', 'sound-extra-group');
  const dynSummary = create('summary');
  const dynToggles = create('div', 'sound-toggles');
  const dynSliders = create('div', 'sound-effects');
  dynDetails.append(dynSummary, dynToggles, dynSliders);
  const dynBoolControls = makeControlList([
    ['bassMonoEnabled','ベース・モノラル化 (Bass Mono)','Bass Mono Maker',null,'bool'],
    ['multibandEnabled','3バンド・マルチバンドダイナミクス','3-Band Multiband Dynamics',null,'bool'],
    ['nightMode','ナイトモード','Night mode',null,'bool']
  ], dynToggles);
  const dynSliderControls = makeControlList([
    ['bassMonoFreq','ベースモノラル周波数','Bass Mono cutoff',[50,250,5]],
    ['multibandLow','低域マルチバンド (-圧縮/+拡張)','Multiband Low',[-100,100,1]],
    ['multibandMid','中域マルチバンド (-圧縮/+拡張)','Multiband Mid',[-100,100,1]],
    ['multibandHigh','高域マルチバンド (-圧縮/+拡張)','Multiband High',[-100,100,1]],
    ['compressor','コンプレッサー','Compressor',[0,100,1]],
    ['compMix','コンプ並列ミックス (Dry/Wet)','Parallel Comp Mix',[0,100,1]],
    ['peakGuard','突発音量ガード','Peak guard',[0,100,1]],
    ['transientAttack','トランジェント (アタック)','Transient Attack',[-100,100,1]],
    ['transientSustain','トランジェント (余韻)','Transient Sustain',[-100,100,1]],
    ['resonanceSuppress','レゾナンス除去 (Soothe風)','Resonance Suppressor',[0,100,1]]
  ], dynSliders);

  const stageDetails = create('details', 'sound-extra-group');
  const stageSummary = create('summary');
  const stageToggles = create('div', 'sound-toggles');
  const stageSliders = create('div', 'sound-effects');
  stageDetails.append(stageSummary, stageToggles, stageSliders);
  const stageBoolControls = makeControlList([
    ['imagerEnabled','4帯域ステレオイメージャー','4-Band Stereo Imager',null,'bool'],
    ['resonatorEnabled','倍音レゾネーター','Harmonic Resonator',null,'bool'],
    ['lrPhaseInvertR','右ch 位相反転 (アライメント)','Right Ch Phase Invert',null,'bool'],
    ['mono','モノラル','Mono',null,'bool'],
    ['swapChannels','左右反転','Swap L/R',null,'bool'],
    ['phaseInvert','位相反転','Phase invert',null,'bool']
  ], stageToggles);
  const stageSliderControls = makeControlList([
    ['imagerLow','4帯域イメージャー: 低域','Imager Low (<150Hz)',[0,200,1]],
    ['imagerMid','4帯域イメージャー: 中域','Imager Mid (150-2.5k)',[0,200,1]],
    ['imagerHigh','4帯域イメージャー: 高域','Imager High (2.5k-10k)',[0,200,1]],
    ['imagerAir','4帯域イメージャー: 超高域','Imager Air (>10kHz)',[0,200,1]],
    ['lrDelayMs','L/R タイムアライメント','L/R Time Alignment',[-5,5,0.01]],
    ['resonatorAmount','倍音レゾネーター強度','Harmonic Resonator',[0,100,1]],
    ['resonatorFreq','倍音レゾネーター基音','Resonator Fundamental',[100,1000,1]],
    ['centerFocus','センターフォーカス','Center focus',[-100,100,1]],
    ['balance','左右バランス','L/R balance',[-100,100,1]]
  ], stageSliders);

  // Mastering Dynamics, Harmonics & Custom IR
  const masterDetails = create('details', 'sound-extra-group');
  const masterSummary = create('summary');
  const masterSliders = create('div', 'sound-effects');
  const masterToggles = create('div', 'sound-toggles');
  const irRow = create('div', 'sound-ir-row');
  const irLoadBtn = create('button', 'sound-action-btn'); irLoadBtn.type = 'button';
  const irClearBtn = create('button', 'sound-action-btn'); irClearBtn.type = 'button';
  const irFileIn = create('input'); irFileIn.type = 'file'; irFileIn.accept = '.wav,.flac,.ogg,.mp3,.m4a,.aac,.sofa'; irFileIn.hidden = true;
  const irNameSpan = create('span', 'sound-ir-name');
  irRow.append(irLoadBtn, irFileIn, irClearBtn, irNameSpan);

  // Interactive DSP Chain Reordering Row
  const chainOrderBox = create('div', 'sound-chain-order');
  const chainOrderTitle = create('span', 'sound-chain-title');
  const chainChipsWrap = create('div', 'sound-chain-chips');
  chainOrderBox.append(chainOrderTitle, chainChipsWrap);
  telemetryBox.append(chainOrderBox);

  // Audio Analyzers (Hi-Res Spectrogram, Clipping/DR Map, A4 Pitch Timeline)
  const analyzerDetails = create('details', 'sound-extra-group sound-analyzer-group');
  const analyzerSummary = create('summary');
  const specHeader = create('div', 'sound-analyzer-header');
  const specLabel = create('span');
  const specBadge = create('span', 'signal-badge is-pure');
  specBadge.textContent = '—';
  specHeader.append(specLabel, specBadge);
  const specCanvas = create('canvas', 'sound-analyzer-canvas');
  specCanvas.width = 420; specCanvas.height = 84;
  const drHeader = create('div', 'sound-analyzer-header');
  const drLabel = create('span');
  const drBadge = create('span', 'sound-meter-val');
  drHeader.append(drLabel, drBadge);
  const drCanvas = create('canvas', 'sound-analyzer-canvas');
  drCanvas.width = 420; drCanvas.height = 56;
  const a4Header = create('div', 'sound-analyzer-header');
  const a4Label = create('span');
  const a4ApplyBtn = create('button', 'sound-action-btn'); a4ApplyBtn.type = 'button';
  a4Header.append(a4Label, a4ApplyBtn);
  const a4Canvas = create('canvas', 'sound-analyzer-canvas');
  a4Canvas.width = 420; a4Canvas.height = 56;
  analyzerDetails.append(analyzerSummary, specHeader, specCanvas, drHeader, drCanvas, a4Header, a4Canvas);

  const drHistory = [], tpHistory = [], a4History = [];
  let lastDetectedA4 = 440;
  a4ApplyBtn.onclick = () => {
    if (onApplyA4 && Number.isFinite(lastDetectedA4)) onApplyA4(lastDetectedA4);
  };

  masterDetails.append(masterSummary, masterSliders, masterToggles, irRow);

  const masterSliderControls = makeControlList([
    ['upsampleFactor','整数倍アップサンプリング','Integer upsampling',[['off','オフ (1×)','Off (1×)'],['2x','2× (88.2/96k)','2× (88.2/96k)'],['4x','4× (176.4/192k)','4× (176.4/192k)']],'str'],
    ['digitalFilter','デジタルフィルター特性','Digital filter',[['linear_sharp','Linear Phase (Sharp)','Linear Phase (Sharp)'],['linear_slow','Linear Phase (Slow)','Linear Phase (Slow)'],['min_phase','Minimum Phase','Minimum Phase'],['apodizing','Apodizing','Apodizing']],'str'],
    ['ditherMode','ディザ＆ノイズシェーピング','Dither & Noise Shaping',[['off','オフ','Off'],['tpdf','TPDF ディザ','TPDF Dither'],['shaped','聴感ノイズシェーピング','Psychoacoustic Shaping']],'str'],
    ['ditherBits','出力ビット深度','Dither bit depth',[[16,'16-bit','16-bit'],[20,'20-bit','20-bit'],[24,'24-bit','24-bit']]],
    ['targetLufs','目標 LUFS オートレベラー','Target LUFS Auto-Leveler',[[0,'オフ','Off'],[-14,'-14 LUFS (Streaming)','-14 LUFS (Streaming)'],[-16,'-16 LUFS (Apple/Broadcast)','-16 LUFS (Apple/Broadcast)'],[-18,'-18 LUFS (Hi-Fi)','-18 LUFS (Hi-Fi)'],[-23,'-23 LUFS (EBU R128)','-23 LUFS (EBU R128)']]],
    ['limiterCeiling','リミッター上限','Limiter ceiling',[-3,0,0.1]],
    ['harmonicTube','真空管倍音 (偶数次)','Tube harmonics (Even)',[0,100,1]],
    ['harmonicTape','テープ倍音 (奇数次)','Tape harmonics (Odd)',[0,100,1]],
    ['harmonicsMix','倍音並列ミックス (Dry/Wet)','Parallel Harmonics Mix',[0,100,1]],
    ['oversampleHarmonics','倍音オーバーサンプリング','Harmonic oversampling',[[1,'1×','1×'],[2,'2×','2×'],[4,'4×','4×']]],
    ['declipper','デクリッパー (音割れ復元)','De-clipper',[0,100,1]],
    ['irPreset','内蔵スタジオ IR プリセット','Built-in Studio IR',(sound.builtinIRs || []).map(p => [p.id, p.ja, p.en]),'str'],
    ['irMix','IR ミックス','IR Mix',[0,100,1]],
    ['irPreDelay','IR プリディレイ','IR Pre-delay',[0,100,1]],
    ['resamplerQuality','リサンプラー精度','Resampler quality',[['standard','16-tap 標準','16-tap Standard'],['ultra','64-tap Kaiser 超高精度','64-tap Kaiser Ultra']],'str']
  ], masterSliders);
  const masterBoolControls = makeControlList([
    ['truePeakLimiter','ルックアヘッド True-Peak リミッター','Lookahead True-Peak Limiter',null,'bool'],
    ['dynamicLoudness','ISO 226 音量連動ラウドネス','ISO 226 Dynamic Loudness',null,'bool'],
    ['irEnabled','カスタム IR コンボリューション','Custom IR Convolution',null,'bool'],
    ['formantPreserve','フォルマント維持 (調律時)','Formant Preservation',null,'bool'],
    ['nativeSampleRate','曲別ネイティブ SampleRate 追従','Native Sample Rate Auto-Follow',null,'bool']
  ], masterToggles);

  irLoadBtn.onclick = () => irFileIn.click();
  irFileIn.onchange = async () => {
    const f = irFileIn.files?.[0];
    irFileIn.value = '';
    if (f && onLoadIR) await onLoadIR(f);
  };
  irClearBtn.onclick = () => {
    if (onClearIR) onClearIR();
    update({irEnabled:false, irName:''});
  };

  const extraDetails = create('details', 'sound-extra-group');
  const extraSummary = create('summary');
  const extraSliders = create('div', 'sound-effects');
  const extraToggles = create('div', 'sound-toggles');
  extraDetails.append(extraSummary, extraSliders, extraToggles);
  const extraSliderControls = makeControlList([
    ['warmth','ウォームス','Warmth',[0,100,1]],
    ['deEsser','ディエッサー','De-esser',[0,100,1]],
    ['highSmooth','高音マイルド','High-freq smooth',[0,100,1]],
    ['loudness','ラウドネス補正','Loudness',[0,100,1]],
    ['lofi','Lo-Fi / テープ','Lo-Fi / Tape',[0,100,1]],
    ['chorus','ソフトコーラス','Soft chorus',[0,100,1]],
    ['autoPan','オートパン（ゆらぎ）','Auto-pan',[0,100,1]]
  ], extraSliders);
  const extraBoolControls = makeControlList([
    ['radio','ラジオ風','Radio',null,'bool']
  ], extraToggles);

  const controlsWithUnits = [
    ...coreControls, ...dynBoolControls, ...dynSliderControls,
    ...stageBoolControls, ...stageSliderControls,
    ...masterSliderControls, ...masterBoolControls,
    ...extraSliderControls, ...extraBoolControls
  ];
  const effectsHeading = create('strong', 'sound-effects-title');

  // Sub-tabs inside sound rack for clean organization without losing any feature
  let activeSubTab = 'eq';
  const subTabs = create('nav', 'segmented sound-subtabs');
  const tabEqBtn = create('button'); tabEqBtn.type = 'button';
  const tabFxBtn = create('button'); tabFxBtn.type = 'button';
  const tabMasterBtn = create('button'); tabMasterBtn.type = 'button';
  subTabs.append(tabEqBtn, tabFxBtn, tabMasterBtn);

  const pageEq = create('div', 'sound-subpage');
  pageEq.append(bands, peqDetails, hearDetails);
  const pageFx = create('div', 'sound-subpage');
  pageFx.append(fxPresetBar, effectsHeading, spatialBasicDetails, dynDetails, stageDetails, extraDetails);
  const pageMaster = create('div', 'sound-subpage');
  telemetryBox.open = true;
  masterDetails.open = true;
  const toolsRow = create('div', 'sound-peq-toolbar');
  const roomEqBtn = create('button', 'sound-action-btn'); roomEqBtn.type = 'button';
  const diagBtn = create('button', 'sound-action-btn'); diagBtn.type = 'button';
  toolsRow.append(roomEqBtn, diagBtn);
  roomEqBtn.onclick = () => openRoomEqModal();
  diagBtn.onclick = () => openDiagnosticsModal();
  pageMaster.append(telemetryBox, toolsRow, analyzerDetails, masterDetails);

  function openRoomEqModal() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const overlay = create('div', 'sound-modal-overlay');
    const card = create('div', 'sound-modal-card');
    const title = create('h4'); title.textContent = translate('Room EQ マイク音響測定ウィザード', 'Room EQ Microphone Sweep Wizard');
    const desc = create('p', 'sound-modal-desc');
    desc.textContent = translate('スピーカーから20Hz〜20kHzのスイープ音を鳴らし、マイクで部屋の定在波を測定して補正PEQを自動生成します。', 'Plays a 20Hz–20kHz sweep and uses your microphone to measure room modes and generate inverse PEQ bands.');
    const statusOut = create('div', 'sound-modal-step');
    statusOut.textContent = translate('準備完了（静かな環境で開始してください）', 'Ready (start in a quiet room)');
    const startBtn = create('button', 'sound-action-btn'); startBtn.type = 'button'; startBtn.textContent = translate('測定開始 (約3秒)', 'Start Sweep (3s)');
    const applyBtn = create('button', 'sound-action-btn'); applyBtn.type = 'button'; applyBtn.textContent = translate('補正PEQを適用', 'Apply Room EQ'); applyBtn.disabled = true;
    const closeBtn = create('button', 'sound-action-btn'); closeBtn.type = 'button'; closeBtn.textContent = translate('閉じる', 'Close');
    const actions = create('div', 'sound-peq-toolbar');
    actions.append(startBtn, applyBtn, closeBtn);
    card.append(title, desc, statusOut, actions);
    overlay.append(card);
    document.body.append(overlay);

    let measuredBands = [];
    let stream = null, ctx = null, timerId = 0, sweepDoneId = 0;
    const cleanup = () => {
      if (timerId) { clearInterval(timerId); timerId = 0; }
      if (sweepDoneId) { clearTimeout(sweepDoneId); sweepDoneId = 0; }
      try { stream?.getTracks?.().forEach(t => t.stop()); } catch {}
      try { ctx?.close?.(); } catch {}
      stream = null; ctx = null;
    };
    const closeRoomModal = () => {
      document.removeEventListener('keydown', onRoomKey);
      cleanup();
      overlay.remove();
    };
    const onRoomKey = e => { if (e.key === 'Escape') closeRoomModal(); };
    document.addEventListener('keydown', onRoomKey);
    overlay.onclick = e => { if (e.target === overlay) closeRoomModal(); };
    closeBtn.onclick = closeRoomModal;
    startBtn.onclick = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        statusOut.textContent = translate('マイクAPIが利用できません（HTTPSまたはデスクトップ環境が必要です）', 'Microphone API unavailable (requires HTTPS or desktop)');
        return;
      }
      cleanup();
      startBtn.disabled = true;
      try {
        stream = await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false, noiseSuppression:false, autoGainControl:false}});
        ctx = new Ctx();
        const mic = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 4096;
        mic.connect(analyser);
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        gain.gain.value = 0.22;
        osc.type = 'sine';
        const now = ctx.currentTime;
        osc.frequency.setValueAtTime(30, now);
        osc.frequency.exponentialRampToValueAtTime(16000, now + 2.8);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 2.85);
        statusOut.textContent = translate('スイープ測定中...', 'Measuring room sweep...');

        const targets = [60, 120, 250, 500, 1000, 2500, 6000, 12000];
        const peaks = new Float64Array(targets.length).fill(-90);
        const bins = new Float32Array(analyser.frequencyBinCount);
        timerId = setInterval(() => {
          if (!ctx) return;
          analyser.getFloatFrequencyData(bins);
          const binHz = ctx.sampleRate / analyser.fftSize;
          targets.forEach((hz, idx) => {
            const b = Math.max(1, Math.min(bins.length - 1, Math.round(hz / binHz)));
            const v = Math.max(bins[b - 1], bins[b], bins[b + 1]);
            if (v > peaks[idx]) peaks[idx] = v;
          });
        }, 40);
        sweepDoneId = setTimeout(() => {
          cleanup();
          const valid = Array.from(peaks).filter(v => v > -85);
          if (valid.length < 3) {
            statusOut.textContent = translate('十分な音量が検出されませんでした。マイクと音量を確認してください。', 'Insufficient signal detected. Check mic and speaker volume.');
            startBtn.disabled = false;
            return;
          }
          const avg = valid.reduce((a, b) => a + b, 0) / valid.length;
          measuredBands = targets.map((hz, idx) => {
            const diff = avg - peaks[idx];
            const gainDb = Math.max(-9, Math.min(6, Number((diff * 0.65).toFixed(1))));
            return sound.normalizePeqBand({enabled:true, type:'peaking', freq:hz, gain:gainDb, q:2.2, channel:'stereo'});
          });
          statusOut.textContent = translate('測定完了！補正カーブを生成しました: ', 'Sweep complete! Generated bands: ') + measuredBands.map(b => `${b.freq}Hz(${b.gain > 0 ? '+' : ''}${b.gain}dB)`).join(', ');
          applyBtn.disabled = false;
          startBtn.disabled = false;
        }, 2950);
      } catch (err) {
        cleanup();
        statusOut.textContent = translate('マイク権限または開始に失敗しました: ', 'Mic error: ') + (err?.message || '');
        startBtn.disabled = false;
      }
    };
    applyBtn.onclick = () => {
      if (!measuredBands.length) return;
      update({peqEnabled:true, peqBands:measuredBands});
      closeRoomModal();
    };
  }

  function openDiagnosticsModal() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    let activeNode = null, activeGain = null;
    const stopSig = () => {
      try { activeNode?.stop?.(); } catch {}
      try { activeNode?.disconnect?.(); } catch {}
      activeNode = null; activeGain = null;
    };
    const overlay = create('div', 'sound-modal-overlay');
    const card = create('div', 'sound-modal-card');
    const title = create('h4'); title.textContent = translate('オーディオシステム診断ベンチ', 'Audio System Diagnostic Bench');
    const desc = create('p', 'sound-modal-desc');
    desc.textContent = translate('スピーカー／ヘッドホンの共振・極性・左右識別・微小ディザ分解能をテストできます。', 'Test driver rattle, L/R polarity, channel ID, and low-level dither resolution.');
    const modeSel = create('select');
    [
      ['sweep', 'サインスイープ (20Hz → 20kHz)', 'Sine Sweep (20Hz → 20kHz)'],
      ['pink', 'ピンクノイズ', 'Pink Noise'],
      ['white', 'ホワイトノイズ', 'White Noise'],
      ['left', '左チャンネル識別 (440Hz L)', 'Left Channel ID (440Hz L)'],
      ['right', '右チャンネル識別 (440Hz R)', 'Right Channel ID (440Hz R)'],
      ['inphase', '極性チェック: 正相 (In-Phase)', 'Polarity: In-Phase (Center)'],
      ['outphase', '極性チェック: 逆相 (Out-of-Phase)', 'Polarity: Out-of-Phase (Diffuse)'],
      ['tone60', '微小分解能テスト (-60 dBFS 1kHz)', 'Low-Level Tone (-60 dBFS 1kHz)'],
      ['tone80', '微小分解能テスト (-80 dBFS 1kHz)', 'Low-Level Tone (-80 dBFS 1kHz)']
    ].forEach(([id, ja, en]) => {
      const o = create('option'); o.value = id; o.textContent = translate(ja, en); modeSel.append(o);
    });
    const row = create('div', 'sound-peq-toolbar');
    const playBtn = create('button', 'sound-action-btn'); playBtn.type = 'button'; playBtn.textContent = translate('テスト信号 再生', 'Play Signal');
    const stopBtn = create('button', 'sound-action-btn'); stopBtn.type = 'button'; stopBtn.textContent = translate('停止', 'Stop');
    const closeBtn = create('button', 'sound-action-btn'); closeBtn.type = 'button'; closeBtn.textContent = translate('閉じる', 'Close');
    row.append(playBtn, stopBtn, closeBtn);
    card.append(title, desc, modeSel, row);
    overlay.append(card);
    document.body.append(overlay);

    playBtn.onclick = () => {
      stopSig();
      ctx.resume().catch(() => {});
      const m = modeSel.value;
      activeGain = ctx.createGain();
      activeGain.gain.value = 0.25;
      activeGain.connect(ctx.destination);
      if (m === 'sweep') {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(20, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(20000, ctx.currentTime + 6);
        osc.connect(activeGain);
        osc.start(); osc.stop(ctx.currentTime + 6.05);
        activeNode = osc;
      } else if (m === 'pink' || m === 'white') {
        const len = ctx.sampleRate * 4;
        const buf = ctx.createBuffer(2, len, ctx.sampleRate);
        for (let ch = 0; ch < 2; ch++) {
          const d = buf.getChannelData(ch);
          let b0 = 0, b1 = 0, b2 = 0;
          for (let i = 0; i < len; i++) {
            const w = Math.random() * 2 - 1;
            if (m === 'white') d[i] = w * 0.4;
            else {
              b0 = 0.997 * b0 + w * 0.029;
              b1 = 0.985 * b1 + w * 0.032;
              b2 = 0.950 * b2 + w * 0.048;
              d[i] = (b0 + b1 + b2 + w * 0.12) * 0.35;
            }
          }
        }
        const src = ctx.createBufferSource();
        src.buffer = buf; src.loop = true; src.connect(activeGain); src.start();
        activeNode = src;
      } else if (m === 'left' || m === 'right') {
        const osc = ctx.createOscillator();
        osc.frequency.value = 440;
        const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
        if (pan) { pan.pan.value = m === 'left' ? -1 : 1; osc.connect(pan).connect(activeGain); }
        else osc.connect(activeGain);
        osc.start(); activeNode = osc;
      } else if (m === 'inphase' || m === 'outphase') {
        const osc = ctx.createOscillator();
        osc.frequency.value = 220;
        const inv = ctx.createGain();
        inv.gain.value = m === 'outphase' ? -1 : 1;
        const merge = ctx.createChannelMerger(2);
        osc.connect(merge, 0, 0);
        osc.connect(inv).connect(merge, 0, 1);
        merge.connect(activeGain);
        osc.start(); activeNode = osc;
      } else {
        const db = m === 'tone80' ? -80 : -60;
        activeGain.gain.value = Math.pow(10, db / 20);
        const osc = ctx.createOscillator();
        osc.frequency.value = 1000;
        osc.connect(activeGain);
        osc.start(); activeNode = osc;
      }
    };
    const closeDiagModal = () => {
      document.removeEventListener('keydown', onDiagKey);
      stopSig();
      ctx.close().catch(() => {});
      overlay.remove();
    };
    const onDiagKey = e => { if (e.key === 'Escape') closeDiagModal(); };
    document.addEventListener('keydown', onDiagKey);
    overlay.onclick = e => { if (e.target === overlay) closeDiagModal(); };
    stopBtn.onclick = stopSig;
    closeBtn.onclick = closeDiagModal;
  }

  const setSubTab = (tab) => {
    activeSubTab = tab;
    pageEq.hidden = tab !== 'eq';
    pageFx.hidden = tab !== 'effects';
    pageMaster.hidden = tab !== 'master';
    tabEqBtn.setAttribute('aria-current', tab === 'eq' ? 'true' : 'false');
    tabFxBtn.setAttribute('aria-current', tab === 'effects' ? 'true' : 'false');
    tabMasterBtn.setAttribute('aria-current', tab === 'master' ? 'true' : 'false');
  };
  tabEqBtn.onclick = () => setSubTab('eq');
  tabFxBtn.onclick = () => setSubTab('effects');
  tabMasterBtn.onclick = () => setSubTab('master');
  setSubTab('eq');

  root.replaceChildren(controls, gearBar, subTabs, pageEq, pageFx, pageMaster);

  const translations = [
    ...options,
    label(gearTitle, '🎧 機器・環境 (音響のみ)', '🎧 Gear / Env (Sound)'),
    label(gearSaveBtn, '名前を付けて保存', 'Save as...'),
    label(gearDelBtn, '削除', 'Delete'),
    renderGearSelect,
    updateSubTabLabels,
    label(spatialBasicSummary, 'フィルター・基本空間・バイノーラル', 'Filters, Spatial & Binaural'),
    label(dynSummary, 'ダイナミクス・マルチバンド・共鳴除去', 'Dynamics, Multiband & Soothe'),
    label(stageSummary, '4帯域イメージャー・L/Rアライメント・倍音共鳴', '4-Band Imager, L/R Align & Resonator'),
    ...fxPresetTranslations,
    () => { caption.textContent = translate('10バンドEQ','10-band EQ') + ' · dB'; },
    label(enableText, 'EQ・エフェクトを有効にする', 'Enable EQ and effects'),
    label(directText, 'ピュアダイレクト', 'Pure Direct'),
    label(abBtn, 'A/B 比較', 'A/B compare'),
    label(gainMatchText, '音量一致', 'Gain match'),
    label(abxBtn, 'ABXテスト', 'ABX test'),
    label(resetFxBtn, 'エフェクトをリセット', 'Reset effects'),
    label(telemetrySummary, 'シグナルパス・高精度メーター', 'Signal path & precision meters'),
    label(peqSummary, 'パラメトリックEQ (16バンド) & AutoEQ', 'Parametric EQ (16-band) & AutoEQ'),
    label(peqEnableText, 'PEQ 有効', 'Enable PEQ'),
    label(peqLinText, 'リニアフェーズ FIR', 'Linear Phase FIR'),
    label(peqAddBtn, '+ バンド追加', '+ Add band'),
    label(peqAutoEqBtn, 'AutoEQ (.txt) 読込', 'Import AutoEQ (.txt)'),
    label(peqClearBtn, 'PEQ クリア', 'Clear PEQ'),
    () => { hpSearch.placeholder = translate('ヘッドホン / イヤホン検索...', 'Search headphone / IEM...'); },
    label(hpApplyBtn, '機種補正を適用', 'Apply AutoEQ'),
    label(hearSummary, '左右別・聴力キャリブレーション (オージオグラムEQ)', 'L/R Hearing Calibration (Audiogram EQ)'),
    label(hearEnableText, '聴力補正を有効にする', 'Enable hearing calibration'),
    label(hearTestBtn, '簡易聴力テスト', 'Hearing test'),
    label(hearResetBtn, '補正リセット', 'Reset calibration'),
    label(chainOrderTitle, 'DSP処理順序 (ドラッグ / ◀▶ で並替):', 'DSP chain order (drag / ◀▶):'),
    label(analyzerSummary, '音響解析・ハイレゾ真偽チェック・A4推移', 'Audio Analyzers (Spectrogram, DR, A4)'),
    label(specLabel, 'スペクトログラム (ハイレゾ帯域チェック)', 'Spectrogram (Hi-Res bandwidth)'),
    label(drLabel, 'クリッピング ＆ ダイナミックレンジ (DR) 推移', 'Clipping & Dynamic Range (DR) map'),
    label(a4Label, 'A4 基準ピッチ推移', 'A4 pitch timeline'),
    label(a4ApplyBtn, '検出A4を調律に適用', 'Apply detected A4'),
    label(roomEqBtn, 'マイク音響測定 (Room EQ)', 'Room EQ Mic Sweep'),
    label(diagBtn, '診断テスト信号ベンチ', 'Diagnostic Signals'),
    label(effectsHeading, 'エフェクト・空間フィルター', 'Effects and spatial filters'),
    label(masterSummary, 'マスタリング・IR・リサンプラー', 'Mastering dynamics, IR & resampler'),
    label(irLoadBtn, 'IRファイル読込 (.wav等)', 'Load IR file (.wav, etc.)'),
    label(irClearBtn, 'IR解除', 'Clear IR'),
    label(extraSummary, '詳細エフェクト・質感', 'Advanced effects & texture'),
    ...controlsWithUnits.flatMap(control => control.translate)
  ];

  function valuesEqual(a, b) {
    if (a === b) return true;
    if (Array.isArray(a) && Array.isArray(b)) {
      return a.length === b.length && a.every((v, i) => v === b[i]);
    }
    return false;
  }

  function matchingEffectPreset() {
    for (const [key, preset] of Object.entries(sound.effectPresets || {})) {
      const expected = {...sound.effectDefaults, ...preset.values};
      if (Object.keys(sound.effectDefaults).every(k => valuesEqual(current[k], expected[k]))) return key;
    }
    return '';
  }

  function updateSubTabLabels() {
    const eqCount = (sound.bandValues(current).some(Boolean) ? 1 : 0) + (current.peqEnabled ? 1 : 0) + (current.hearingCalEnabled ? 1 : 0);
    const fxCount = [
      current.lowCut, current.highCut, current.bassBoost, current.clearVoice, current.reverb, current.earlyReflections,
      current.width !== 100, current.exciter, current.crossfeed, current.virtualRoom && current.virtualRoom !== 'off',
      current.bassMonoEnabled, current.multibandEnabled, current.compressor, current.peakGuard, current.nightMode,
      current.transientAttack, current.transientSustain, current.resonanceSuppress,
      current.imagerEnabled, current.resonatorEnabled, Math.abs(current.lrDelayMs || 0) > 0.005, current.lrPhaseInvertR,
      current.centerFocus, current.balance, current.mono, current.swapChannels, current.phaseInvert,
      current.warmth, current.deEsser, current.highSmooth, current.loudness, current.lofi, current.chorus, current.autoPan, current.radio
    ].filter(Boolean).length;
    const masterCount = [
      current.upsampleFactor && current.upsampleFactor !== 'off',
      current.digitalFilter && current.digitalFilter !== 'linear_sharp',
      current.ditherMode && current.ditherMode !== 'off',
      current.targetLufs < 0, current.harmonicTube, current.harmonicTape, current.declipper,
      current.irEnabled || (current.irPreset && current.irPreset !== 'off'),
      current.dynamicLoudness, current.formantPreserve, current.nativeSampleRate
    ].filter(Boolean).length;
    tabEqBtn.textContent = translate('EQ・特性', 'EQ & Curve') + (eqCount ? ` (${eqCount})` : '');
    tabFxBtn.textContent = translate('空間・エフェクト', 'Spatial & FX') + (fxCount ? ` (${fxCount})` : '');
    tabMasterBtn.textContent = translate('計測・IR・マスタリング', 'Meters, IR & Mastering') + (masterCount ? ` (${masterCount})` : '');
  }

  function render() {
    mode.value = current.mode;
    enabled.checked = current.enabled;
    direct.checked = Boolean(current.pureDirect);
    gainMatchCheck.checked = Boolean(current.gainMatchAB);
    abBtn.setAttribute('aria-pressed', String(abBypass));
    root.classList.toggle('sound-bypassed', !current.enabled || Boolean(current.pureDirect) || abBypass);
    fxPresetSelect.value = matchingEffectPreset();
    peqEnableCheck.checked = Boolean(current.peqEnabled);
    peqLinCheck.checked = Boolean(current.peqLinearPhase);
    if (current.headphonePreset && Array.from(hpSelect.options).some(o => o.value === current.headphonePreset)) {
      hpSelect.value = current.headphonePreset;
    }
    irNameSpan.textContent = current.irName ? current.irName : translate('IR未設定', 'No IR loaded');
    const activeBands = sound.bandValues(current);
    bandInputs.forEach(({input, amount}, index) => {
      input.value = activeBands[index];
      amount.value = format(activeBands[index]);
      input.setAttribute('aria-valuetext', format(activeBands[index], ' dB'));
    });
    for (const {key, input, output, choices, isBool} of controlsWithUnits) {
      if (isBool) { input.checked = Boolean(current[key]); continue; }
      input.value = current[key];
      if (!choices) {
        output.value = formatEffectValue(key, current[key]);
        input.setAttribute('aria-valuetext', output.value);
      }
    }
    renderPeqList();
    drawPeqGraph();
    hearEnableCheck.checked = Boolean(current.hearingCalEnabled);
    (current.hearingLeft || [0,0,0,0,0,0]).forEach((v, i) => {
      if (hearInputs.left[i]) hearInputs.left[i].value = v;
      if (hearInputs.outL[i]) hearInputs.outL[i].textContent = (v > 0 ? '+' : '') + Number(v).toFixed(1);
    });
    (current.hearingRight || [0,0,0,0,0,0]).forEach((v, i) => {
      if (hearInputs.right[i]) hearInputs.right[i].value = v;
      if (hearInputs.outR[i]) hearInputs.outR[i].textContent = (v > 0 ? '+' : '') + Number(v).toFixed(1);
    });
    renderChainOrder();
    updateSubTabLabels();
  }

  function renderChainOrder() {
    chainChipsWrap.replaceChildren();
    const order = sound.normalizeChainOrder(current.dspChainOrder);
    const names = {
      peq: translate('PEQ', 'PEQ'),
      harmonics: translate('倍音', 'Harmonics'),
      dynamics: translate('ダイナミクス', 'Dynamics'),
      spatial: translate('空間', 'Spatial'),
      ir: translate('IR', 'IR')
    };
    let dragIdx = -1;
    order.forEach((id, idx) => {
      const chip = create('div', 'sound-chain-chip');
      chip.draggable = true;
      const move = (from, to) => {
        if (to < 0 || to >= order.length || from === to) return;
        const next = order.slice();
        const [item] = next.splice(from, 1);
        next.splice(to, 0, item);
        update({dspChainOrder:next});
      };
      chip.ondragstart = () => { dragIdx = idx; chip.classList.add('is-dragging'); };
      chip.ondragend = () => { dragIdx = -1; chip.classList.remove('is-dragging'); };
      chip.ondragover = e => { e.preventDefault(); };
      chip.ondrop = e => { e.preventDefault(); if (dragIdx >= 0) move(dragIdx, idx); };
      const leftBtn = create('button', 'sound-chain-mv'); leftBtn.type = 'button'; leftBtn.textContent = '◀';
      leftBtn.disabled = idx === 0;
      leftBtn.onclick = () => move(idx, idx - 1);
      const lbl = create('span'); lbl.textContent = names[id] || id;
      const rightBtn = create('button', 'sound-chain-mv'); rightBtn.type = 'button'; rightBtn.textContent = '▶';
      rightBtn.disabled = idx === order.length - 1;
      rightBtn.onclick = () => move(idx, idx + 1);
      chip.append(leftBtn, lbl, rightBtn);
      chainChipsWrap.append(chip);
    });
  }

  function emitCurrent() {
    onChange(abBypass ? sound.settings({...current, pureDirect:true}) : current);
  }
  function update(changes) {
    abBypass = false;
    current = sound.settings({...current, ...changes});
    render();
    emitCurrent();
  }

  mode.oninput = () => update({mode:mode.value});
  enabled.oninput = () => update({enabled:enabled.checked});
  direct.oninput = () => update({pureDirect:direct.checked});
  gainMatchCheck.onchange = () => update({gainMatchAB:gainMatchCheck.checked});
  abBtn.onclick = () => {
    abBypass = !abBypass;
    render();
    emitCurrent();
    if (onABToggle) onABToggle(abBypass, current);
  };
  if (onOpenABX) abxBtn.onclick = () => onOpenABX();
  resetFxBtn.onclick = () => update({...sound.effectDefaults});
  fxPresetSelect.onchange = () => {
    const preset = sound.effectPresets?.[fxPresetSelect.value];
    if (!preset) return;
    update({...sound.effectDefaults, ...preset.values});
  };

  function updateTelemetry({signalPath, meters, preBins, postBins, sampleRate, gonioSamples} = {}) {
    if (signalPath) {
      signalPathEl.replaceChildren();
      const badge = create('span', 'signal-badge ' + (signalPath.bitTransparent ? 'is-pure' : 'is-dsp'));
      badge.textContent = signalPath.bitTransparent ? 'Bit-Transparent / Pure Direct' : `DSP Active · ${(signalPath.sampleRate / 1000).toFixed(1)} kHz`;
      signalPathEl.append(badge);
      for (const st of signalPath.stages || []) {
        const chip = create('span', 'signal-stage-chip');
        chip.textContent = st.label;
        signalPathEl.append(chip);
      }
    }
    if (meters) {
      mLufsM.textContent = meters.lufsM > -69 ? `${meters.lufsM} LUFS` : '—';
      mLufsI.textContent = meters.lufsI > -69 ? `${meters.lufsI} LUFS` : '—';
      mTruePeak.textContent = meters.truePeakDb > -89 ? `${meters.truePeakDb} dBTP` : '—';
      mCrest.textContent = meters.crestDb > 0 ? `${meters.crestDb} dB` : '—';
      mCorr.textContent = Number.isFinite(meters.correlation) ? (meters.correlation >= 0 ? '+' : '') + meters.correlation.toFixed(2) : '—';
    }
    if (preBins || postBins) {
      drawPeqGraph(preBins, postBins, sampleRate || 48000);
      if (postBins && analyzerDetails.open) {
        const sr = sampleRate || 48000;
        const nyquist = sr / 2;
        const sCtx = typeof specCanvas.getContext === 'function' ? specCanvas.getContext('2d') : null;
        if (sCtx) {
          const sw = specCanvas.width, sh = specCanvas.height;
          try {
            const img = sCtx.getImageData(1, 0, sw - 1, sh);
            sCtx.putImageData(img, 0, 0);
          } catch {}
          let highestActiveHz = 0;
          for (let y = 0; y < sh; y++) {
            const normF = 1 - y / (sh - 1);
            const bin = Math.min(postBins.length - 1, Math.floor(normF * (postBins.length - 1)));
            const v = postBins[bin] || 0;
            if (v > 32) highestActiveHz = Math.max(highestActiveHz, normF * nyquist);
            const hue = Math.max(0, 220 - (v / 255) * 200);
            const light = Math.min(72, 8 + (v / 255) * 65);
            sCtx.fillStyle = `hsl(${hue}, 88%, ${light}%)`;
            sCtx.fillRect(sw - 1, y, 1, 1);
          }
          specBadge.textContent = highestActiveHz >= 21000 ? `Hi-Res (${(highestActiveHz/1000).toFixed(1)}kHz)`
            : highestActiveHz >= 17500 ? `CD / Lossless (${(highestActiveHz/1000).toFixed(1)}kHz)`
            : highestActiveHz > 1000 ? `Lossy / Bandlimited (${(highestActiveHz/1000).toFixed(1)}kHz)`
            : '—';
        }
        if (typeof OnigiriPitchDetector !== 'undefined') {
          const est = OnigiriPitchDetector.detectA4FromSpectrum(postBins, sr, postBins.length * 2);
          if (est && est.confidence > 0.15) {
            lastDetectedA4 = est.a4Hz;
            a4History.push(est.a4Hz);
            if (a4History.length > 140) a4History.shift();
            a4ApplyBtn.textContent = `${translate('適用', 'Apply')}: ${est.a4Hz} Hz`;
            const aCtx = typeof a4Canvas.getContext === 'function' ? a4Canvas.getContext('2d') : null;
            if (aCtx) {
              const aw = a4Canvas.width, ah = a4Canvas.height;
              aCtx.fillStyle = 'rgba(10,14,24,0.85)'; aCtx.fillRect(0, 0, aw, ah);
              aCtx.strokeStyle = 'rgba(255,255,255,0.15)'; aCtx.beginPath();
              aCtx.moveTo(0, ah / 2); aCtx.lineTo(aw, ah / 2); aCtx.stroke();
              aCtx.strokeStyle = '#38bdf8'; aCtx.lineWidth = 1.6; aCtx.beginPath();
              a4History.forEach((hz, i) => {
                const x = (i / Math.max(1, a4History.length - 1)) * aw;
                const y = ah / 2 - ((hz - 440) / 15) * (ah * 0.45);
                if (i === 0) aCtx.moveTo(x, y); else aCtx.lineTo(x, y);
              });
              aCtx.stroke();
            }
          }
        }
      }
    }
    if (meters && analyzerDetails.open) {
      drHistory.push(meters.crestDb || 0);
      tpHistory.push(meters.truePeakDb ?? -90);
      if (drHistory.length > 140) drHistory.shift();
      if (tpHistory.length > 140) tpHistory.shift();
      const avgDr = drHistory.length ? Math.round(drHistory.reduce((a, b) => a + b, 0) / drHistory.length) : 0;
      drBadge.textContent = avgDr > 0 ? `DR${avgDr}` : '—';
      const dCtx = typeof drCanvas.getContext === 'function' ? drCanvas.getContext('2d') : null;
      if (dCtx) {
        const dw = drCanvas.width, dh = drCanvas.height;
        dCtx.fillStyle = 'rgba(10,14,24,0.85)'; dCtx.fillRect(0, 0, dw, dh);
        dCtx.strokeStyle = '#2dd4bf'; dCtx.lineWidth = 1.5; dCtx.beginPath();
        drHistory.forEach((dr, i) => {
          const x = (i / Math.max(1, drHistory.length - 1)) * dw;
          const y = dh - Math.min(dh - 2, Math.max(2, (dr / 24) * dh));
          if (i === 0) dCtx.moveTo(x, y); else dCtx.lineTo(x, y);
        });
        dCtx.stroke();
        tpHistory.forEach((tp, i) => {
          if (tp > -0.1) {
            const x = (i / Math.max(1, tpHistory.length - 1)) * dw;
            dCtx.fillStyle = '#f87171';
            dCtx.fillRect(x - 1, 0, 3, 6);
          }
        });
      }
    }
    if (gonioSamples) {
      const ctx = typeof gonioCanvas.getContext === 'function' ? gonioCanvas.getContext('2d') : null;
      if (ctx) {
        const gw = gonioCanvas.width, gh = gonioCanvas.height;
        ctx.fillStyle = 'rgba(10,14,24,0.35)';
        ctx.fillRect(0, 0, gw, gh);
        ctx.strokeStyle = 'rgba(45,212,191,0.75)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        const midX = gw / 2, midY = gh / 2, scale = gw * 0.42;
        for (let i = 0; i < gonioSamples.length; i += 2) {
          const l = gonioSamples[i], r = gonioSamples[i + 1] ?? l;
          const x = midX + (l - r) * scale;
          const y = midY - (l + r) * scale;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }
  }

  const relabel = () => translations.forEach(t => t());
  relabel();
  render();
  return {
    relabel,
    replace(value) { current = sound.settings(value); render(); },
    setGearProfiles(profiles, activeName = activeGearName) {
      savedGearProfiles = sanitizeProfiles(profiles);
      activeGearName = isSafeKey(activeName) && Object.hasOwn(savedGearProfiles, activeName) ? activeName : '';
      renderGearSelect();
    },
    getGearProfiles: () => ({...savedGearProfiles}),
    updateTelemetry,
    isABBypass: () => abBypass
  };
}
