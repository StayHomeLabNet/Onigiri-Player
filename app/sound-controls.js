'use strict';

function mountSoundControls(root, initial, {translate, onChange, onLoadIR, onClearIR, onOpenABX, onABToggle, isRemote = false}) {
  const sound = OnigiriSound;
  let current = sound.settings(initial);
  let abBypass = false;
  let selectedPeqIdx = 0;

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
  const abBtn = create('button', 'sound-action-btn');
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

  const peqCanvas = create('canvas', 'sound-peq-canvas');
  peqCanvas.width = 460; peqCanvas.height = 150;
  const peqBandList = create('div', 'sound-peq-list');
  peqDetails.append(peqSummary, peqTopRow, peqCanvas, peqBandList);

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
    peqBandList.replaceChildren();
    (current.peqBands || []).forEach((b, idx) => {
      const row = create('div', 'sound-peq-row' + (idx === selectedPeqIdx ? ' is-selected' : ''));
      const en = create('input'); en.type = 'checkbox'; en.checked = b.enabled !== false;
      en.onchange = () => {
        const next = current.peqBands.slice();
        next[idx] = {...b, enabled:en.checked};
        update({peqBands:next});
      };
      const typeSel = create('select');
      for (const t of sound.peqTypes) typeSel.append(new Option(t.toUpperCase(), t));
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
      for (const c of sound.peqChannels) chSel.append(new Option(c.toUpperCase(), c));
      chSel.value = b.channel || 'stereo';
      chSel.onchange = () => {
        const next = current.peqBands.slice();
        next[idx] = {...b, channel:chSel.value};
        update({peqBands:next});
      };
      const del = create('button', 'sound-action-btn'); del.type = 'button'; del.textContent = '×';
      del.onclick = () => {
        const next = current.peqBands.filter((_, i) => i !== idx);
        selectedPeqIdx = Math.max(0, Math.min(selectedPeqIdx, next.length - 1));
        update({peqBands:next});
      };
      row.append(en, typeSel, fIn, gIn, qIn, chSel, del);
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
      update({peqEnabled:true, peqPreamp:parsed.preampDb, peqBands:parsed.bands});
    }
  };
  peqClearBtn.onclick = () => { selectedPeqIdx = 0; update({peqEnabled:false, peqPreamp:0, peqBands:[]}); };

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
    return {key, input, output, choices, isBool, kind, translate:trans};
  });

  const formatEffectValue = (key, val) => {
    if (key === 'balance') return val === 0 ? 'C' : (val < 0 ? 'L' + Math.abs(val) : 'R' + val);
    if (key === 'centerFocus') return (val > 0 ? '+' : '') + val + '%';
    if (key === 'crossfeedAngle') return val + '°';
    if (key === 'crossfeedCutoff') return val + ' Hz';
    if (key === 'limiterCeiling') return Number(val).toFixed(1) + ' dBTP';
    if (key === 'irPreDelay') return val + ' ms';
    return val + '%';
  };

  const accents = create('div', 'sound-effects');
  const coreControls = makeControlList([
    ['lowCut','ローカット','Low cut',[[0,'オフ','Off'],...[30,45,60,80,100,150,200,300].map(hz => [hz, hz+' Hz', hz+' Hz'])]],
    ['highCut','ハイカット','High cut',[[0,'オフ','Off'],...[16000,12000,10000,8000,6000,4000].map(hz => [hz, hz+' Hz', hz+' Hz'])]],
    ['bassBoost','バスブースト','Bass boost',[0,100,1]],
    ['clearVoice','クリアボイス','Clear voice',[0,100,1]],
    ['compressor','コンプレッサー','Compressor',[0,100,1]],
    ['peakGuard','突発音量ガード','Peak guard',[0,100,1]],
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
    ['virtualRoom','仮想リスニングルーム','Virtual room',[['off','オフ','Off'],['nearfield','ニアフィールド','Nearfield'],['studio','スタジオ','Studio'],['large','大型スピーカー','Large floorstanding']],'str']
  ], accents);

  // Mastering Dynamics, Harmonics & Custom IR
  const masterDetails = create('details', 'sound-extra-group');
  const masterSummary = create('summary');
  const masterSliders = create('div', 'sound-effects');
  const masterToggles = create('div', 'sound-toggles');
  const irRow = create('div', 'sound-ir-row');
  const irLoadBtn = create('button', 'sound-action-btn'); irLoadBtn.type = 'button';
  const irClearBtn = create('button', 'sound-action-btn'); irClearBtn.type = 'button';
  const irFileIn = create('input'); irFileIn.type = 'file'; irFileIn.accept = '.wav,.flac,.ogg,.mp3,.m4a,.aac'; irFileIn.hidden = true;
  const irNameSpan = create('span', 'sound-ir-name');
  irRow.append(irLoadBtn, irFileIn, irClearBtn, irNameSpan);
  masterDetails.append(masterSummary, masterSliders, masterToggles, irRow);

  const masterSliderControls = makeControlList([
    ['limiterCeiling','リミッター上限','Limiter ceiling',[-3,0,0.1]],
    ['harmonicTube','真空管倍音 (偶数次)','Tube harmonics (Even)',[0,100,1]],
    ['harmonicTape','テープ倍音 (奇数次)','Tape harmonics (Odd)',[0,100,1]],
    ['oversampleHarmonics','倍音オーバーサンプリング','Harmonic oversampling',[[1,'1×','1×'],[2,'2×','2×'],[4,'4×','4×']]],
    ['declipper','デクリッパー (音割れ復元)','De-clipper',[0,100,1]],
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
    ['centerFocus','センターフォーカス','Center focus',[-100,100,1]],
    ['balance','左右バランス','L/R balance',[-100,100,1]],
    ['lofi','Lo-Fi / テープ','Lo-Fi / Tape',[0,100,1]],
    ['chorus','ソフトコーラス','Soft chorus',[0,100,1]],
    ['autoPan','オートパン（ゆらぎ）','Auto-pan',[0,100,1]]
  ], extraSliders);
  const extraBoolControls = makeControlList([
    ['nightMode','ナイトモード','Night mode',null,'bool'],
    ['mono','モノラル','Mono',null,'bool'],
    ['swapChannels','左右反転','Swap L/R',null,'bool'],
    ['radio','ラジオ風','Radio',null,'bool'],
    ['phaseInvert','位相反転','Phase invert',null,'bool']
  ], extraToggles);

  const controlsWithUnits = [...coreControls, ...masterSliderControls, ...masterBoolControls, ...extraSliderControls, ...extraBoolControls];
  const effectsHeading = create('strong', 'sound-effects-title');

  // Sub-tabs inside sound rack for clean organization without losing any feature
  let activeSubTab = 'eq';
  const subTabs = create('nav', 'segmented sound-subtabs');
  const tabEqBtn = create('button'); tabEqBtn.type = 'button';
  const tabFxBtn = create('button'); tabFxBtn.type = 'button';
  const tabMasterBtn = create('button'); tabMasterBtn.type = 'button';
  subTabs.append(tabEqBtn, tabFxBtn, tabMasterBtn);

  const pageEq = create('div', 'sound-subpage');
  pageEq.append(bands, peqDetails);
  const pageFx = create('div', 'sound-subpage');
  pageFx.append(fxPresetBar, effectsHeading, accents, extraDetails);
  const pageMaster = create('div', 'sound-subpage');
  telemetryBox.open = true;
  masterDetails.open = true;
  pageMaster.append(telemetryBox, masterDetails);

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

  root.replaceChildren(controls, subTabs, pageEq, pageFx, pageMaster);

  const translations = [
    ...options,
    label(tabEqBtn, 'EQ・特性', 'EQ & Curve'),
    label(tabFxBtn, '空間・エフェクト', 'Spatial & FX'),
    label(tabMasterBtn, '計測・IR・マスタリング', 'Meters, IR & Mastering'),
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
    label(effectsHeading, 'エフェクト・空間フィルター', 'Effects and spatial filters'),
    label(masterSummary, 'マスタリング・IR・リサンプラー', 'Mastering dynamics, IR & resampler'),
    label(irLoadBtn, 'IRファイル読込 (.wav等)', 'Load IR file (.wav, etc.)'),
    label(irClearBtn, 'IR解除', 'Clear IR'),
    label(extraSummary, '詳細エフェクト・質感', 'Advanced effects & texture'),
    ...controlsWithUnits.flatMap(control => control.translate)
  ];

  function matchingEffectPreset() {
    for (const [key, preset] of Object.entries(sound.effectPresets || {})) {
      const expected = {...sound.effectDefaults, ...preset.values};
      if (Object.keys(sound.effectDefaults).every(k => current[k] === expected[k])) return key;
    }
    return '';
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
    updateTelemetry,
    isABBypass: () => abBypass
  };
}
