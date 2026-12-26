'use strict';

function mountSoundControls(root,initial,{translate,onChange}) {
  const sound = OnigiriSound;
  let current = sound.settings(initial);
  let abBypass = false;
  const create = (tag,className) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    return node;
  };
  const label = (node,ja,en) => () => { node.textContent = translate(ja,en); };
  const mode = create('select'), enabled = create('input'), enableText = create('span');
  enabled.type = 'checkbox';
  const enableLabel = create('label','sound-enable');
  enableLabel.append(enabled,enableText);
  const direct = create('input'), directText = create('span');
  direct.type = 'checkbox';
  const directLabel = create('label','sound-enable');
  directLabel.append(direct,directText);
  const abBtn = create('button','sound-action-btn');
  abBtn.type = 'button';
  abBtn.setAttribute('aria-pressed','false');
  const resetFxBtn = create('button','sound-action-btn');
  resetFxBtn.type = 'button';
  const options = Object.entries({...sound.presets,custom:{ja:'カスタム',en:'Custom'}})
    .map(([key,item]) => {
      const option = create('option');
      option.value = key;
      mode.append(option);
      return label(option,item.ja,item.en);
    });
  const controls = create('div','sound-toolbar');
  const caption = create('span');
  const modeLabel = create('label');
  modeLabel.append(caption,mode);
  const toolActions = create('div','sound-tool-actions');
  toolActions.append(enableLabel,directLabel,abBtn,resetFxBtn);
  controls.append(modeLabel,toolActions);
  const bands = create('div','sound-bands');
  const format = (value,unit = '') => (value > 0 ? '+' : '')+Number(value)+unit;
  const bandInputs = sound.frequencies.map((hz,index) => {
    const fader = create('label','sound-band'), input = create('input'), amount = create('output'), frequency = create('span');
    input.type = 'range';
    input.min = -12; input.max = 12; input.step = .5;
    input.setAttribute('aria-label',hz+' Hz');
    frequency.textContent = hz < 1000 ? String(hz) : (hz/1000)+'k';
    fader.append(amount,input,frequency);
    bands.append(fader);
    input.oninput = () => {
      const next = sound.bandValues(current).slice();
      next[index] = Number(input.value);
      update({mode:'custom',customBands:next});
    };
    return {input,amount};
  });
  const fxPresetBar = create('div','sound-fx-preset-row');
  const fxPresetLabel = create('label');
  const fxPresetTitle = create('span');
  const fxPresetSelect = create('select');
  const fxPresetTranslations = [label(fxPresetTitle,'エフェクトプリセット','Effect preset')];
  const customOpt = create('option');
  customOpt.value = '';
  fxPresetSelect.append(customOpt);
  fxPresetTranslations.push(label(customOpt,'手動設定 / カスタム','Manual / Custom'));
  for (const [key,item] of Object.entries(sound.effectPresets || {})) {
    const opt = create('option');
    opt.value = key;
    fxPresetSelect.append(opt);
    fxPresetTranslations.push(label(opt,item.ja,item.en));
  }
  fxPresetLabel.append(fxPresetTitle,fxPresetSelect);
  fxPresetBar.append(fxPresetLabel);

  const makeControlList = (specs,container) => specs.map(([key,jp,en,values,kind]) => {
    const wrapper = create('label'), title = create('span'), output = create('output');
    const choices = Array.isArray(values?.[0]), isBool = kind === 'bool';
    const input = create(choices ? 'select' : 'input');
    const trans = [label(title,jp,en)];
    if (choices) {
      for (const [id,ja,enText] of values) {
        const item = create('option');
        item.value = id; input.append(item); trans.push(label(item,ja,enText));
      }
    } else if (isBool) {
      input.type = 'checkbox';
      wrapper.className = 'sound-toggle-item';
    } else {
      input.type = 'range';
      [input.min,input.max,input.step] = values;
    }
    if (isBool) wrapper.append(input,title);
    else {
      wrapper.append(title,input);
      if (!choices) wrapper.append(output);
    }
    container.append(wrapper);
    input.oninput = () => {
      if (isBool) update({[key]:input.checked});
      else if (kind === 'str') update({[key]:input.value});
      else update({[key]:Number(input.value)});
    };
    return {key,input,output,choices,isBool,kind,translate:trans};
  });

  const formatEffectValue = (key,val) => {
    if (key === 'balance') return val === 0 ? 'C' : (val < 0 ? 'L'+Math.abs(val) : 'R'+val);
    if (key === 'centerFocus') return (val > 0 ? '+' : '')+val+'%';
    return val+'%';
  };

  const accents = create('div','sound-effects');
  const coreControls = makeControlList([
    ['lowCut','ローカット','Low cut',[[0,'オフ','Off'],...[30,45,60,80,100,150,200,300].map(hz => [hz,hz+' Hz',hz+' Hz'])]],
    ['highCut','ハイカット','High cut',[[0,'オフ','Off'],...[16000,12000,10000,8000,6000,4000].map(hz => [hz,hz+' Hz',hz+' Hz'])]],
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
    ['crossfeedMode','クロスフィード距離','Crossfeed distance',[['close','近い','Close'],['studio','標準','Studio'],['wide','広い','Wide']],'str']
  ],accents);

  const extraDetails = create('details','sound-extra-group');
  const extraSummary = create('summary');
  const extraSliders = create('div','sound-effects');
  const extraToggles = create('div','sound-toggles');
  extraDetails.append(extraSummary,extraSliders,extraToggles);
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
  ],extraSliders);
  const extraBoolControls = makeControlList([
    ['nightMode','ナイトモード','Night mode',null,'bool'],
    ['mono','モノラル','Mono',null,'bool'],
    ['swapChannels','左右反転','Swap L/R',null,'bool'],
    ['radio','ラジオ風','Radio',null,'bool'],
    ['phaseInvert','位相反転','Phase invert',null,'bool']
  ],extraToggles);

  const controlsWithUnits = [...coreControls,...extraSliderControls,...extraBoolControls];
  const effectsHeading = create('strong','sound-effects-title');
  root.replaceChildren(controls,bands,fxPresetBar,effectsHeading,accents,extraDetails);
  const translations = [
    ...options,
    ...fxPresetTranslations,
    () => { caption.textContent = translate('10バンドEQ','10-band EQ')+' · dB'; },
    label(enableText,'EQ・エフェクトを有効にする','Enable EQ and effects'),
    label(directText,'ピュアダイレクト','Pure Direct'),
    label(abBtn,'A/B 比較','A/B compare'),
    label(resetFxBtn,'エフェクトをリセット','Reset effects'),
    label(effectsHeading,'エフェクト・フィルター','Effects and filters'),
    label(extraSummary,'詳細エフェクト・空間・質感','Advanced effects & spatial'),
    ...controlsWithUnits.flatMap(control => control.translate)
  ];
  function matchingEffectPreset() {
    for (const [key,preset] of Object.entries(sound.effectPresets || {})) {
      const expected = {...sound.effectDefaults,...preset.values};
      if (Object.keys(sound.effectDefaults).every(k => current[k] === expected[k])) return key;
    }
    return '';
  }
  function render() {
    mode.value = current.mode;
    enabled.checked = current.enabled;
    direct.checked = Boolean(current.pureDirect);
    abBtn.setAttribute('aria-pressed',String(abBypass));
    root.classList.toggle('sound-bypassed',!current.enabled || Boolean(current.pureDirect) || abBypass);
    fxPresetSelect.value = matchingEffectPreset();
    const activeBands = sound.bandValues(current);
    bandInputs.forEach(({input,amount},index) => {
      input.value = activeBands[index];
      amount.value = format(activeBands[index]);
      input.setAttribute('aria-valuetext',format(activeBands[index],' dB'));
    });
    for (const {key,input,output,choices,isBool} of controlsWithUnits) {
      if (isBool) { input.checked = Boolean(current[key]); continue; }
      input.value = current[key];
      if (!choices) {
        output.value = formatEffectValue(key,current[key]);
        input.setAttribute('aria-valuetext',output.value);
      }
    }
  }
  function emitCurrent() {
    onChange(abBypass ? sound.settings({...current,pureDirect:true}) : current);
  }
  function update(changes) {
    abBypass = false;
    current = sound.settings({...current,...changes});
    render();
    emitCurrent();
  }
  mode.oninput = () => update({mode:mode.value});
  enabled.oninput = () => update({enabled:enabled.checked});
  direct.oninput = () => update({pureDirect:direct.checked});
  abBtn.onclick = () => { abBypass = !abBypass; render(); emitCurrent(); };
  resetFxBtn.onclick = () => update({...sound.effectDefaults});
  fxPresetSelect.onchange = () => {
    const preset = sound.effectPresets?.[fxPresetSelect.value];
    if (!preset) return;
    update({...sound.effectDefaults,...preset.values});
  };
  const relabel = () => translations.forEach(translate => translate());
  relabel();
  render();
  return {
    relabel,
    replace(value) { current = sound.settings(value); render(); }
  };
}
