'use strict';

function mountSoundControls(root,initial,{translate,onChange}) {
  const sound = OnigiriSound;
  let current = sound.settings(initial);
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
  controls.append(modeLabel,enableLabel,directLabel);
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
  const accents = create('div','sound-effects');
  const controlsWithUnits = [
    ['lowCut','ローカット','Low cut',[[0,'オフ','Off'],... [30,45,60,80,100,150,200,300].map(hz => [hz,hz+' Hz',hz+' Hz'])]],
    ['highCut','ハイカット','High cut',[[0,'オフ','Off'],... [16000,12000,10000,8000,6000,4000].map(hz => [hz,hz+' Hz',hz+' Hz'])]],
    ['compressor','コンプレッサー','Compressor',[0,100,1]],
    ['reverb','残響','Reverb',[0,50,1]],
    ['width','ステレオ幅','Stereo width',[0,150,1]],
    ['exciter','高域補完','High-freq exciter',[0,100,1]],
    ['crossfeed','クロスフィード','Crossfeed',[0,100,1]]
  ].map(([key,jp,en,values]) => {
    const wrapper = create('label'), title = create('span'), output = create('output');
    const choices = Array.isArray(values[0]), input = create(choices ? 'select' : 'input');
    const translate = [label(title,jp,en)];
    if (choices) {
      for (const [id,ja,en] of values) {
        const item = create('option');
        item.value = id; input.append(item); translate.push(label(item,ja,en));
      }
    } else {
      input.type = 'range';
      [input.min,input.max,input.step] = values;
    }
    wrapper.append(title,input);
    if (!choices) wrapper.append(output);
    accents.append(wrapper);
    input.oninput = () => update({[key]:Number(input.value)});
    return {key,input,output,choices,translate};
  });
  const effectsHeading = create('strong','sound-effects-title');
  root.replaceChildren(controls,bands,effectsHeading,accents);
  const translations = [
    ...options,() => { caption.textContent = translate('10バンドEQ','10-band EQ')+' · dB'; },label(enableText,'EQ・エフェクトを有効にする','Enable EQ and effects'),
    label(directText,'ピュアダイレクト','Pure Direct'),
    label(effectsHeading,'エフェクト・フィルター','Effects and filters'),...controlsWithUnits.flatMap(control => control.translate)
  ];
  function render() {
    mode.value = current.mode;
    enabled.checked = current.enabled;
    direct.checked = Boolean(current.pureDirect);
    root.classList.toggle('sound-bypassed',!current.enabled || Boolean(current.pureDirect));
    const activeBands = sound.bandValues(current);
    bandInputs.forEach(({input,amount},index) => {
      input.value = activeBands[index];
      amount.value = format(activeBands[index]);
      input.setAttribute('aria-valuetext',format(activeBands[index],' dB'));
    });
    for (const {key,input,output,choices} of controlsWithUnits) {
      input.value = current[key];
      if (!choices) {
        output.value = current[key]+'%';
        input.setAttribute('aria-valuetext',output.value);
      }
    }
  }
  function update(changes) {
    current = sound.settings({...current,...changes});
    render();
    onChange(current);
  }
  mode.oninput = () => update({mode:mode.value});
  enabled.oninput = () => update({enabled:enabled.checked});
  direct.oninput = () => update({pureDirect:direct.checked});
  const relabel = () => translations.forEach(translate => translate());
  relabel();
  render();
  return {
    relabel,
    replace(value) { current = sound.settings(value); render(); }
  };
}
