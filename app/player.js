'use strict';
const $ = id => document.getElementById(id);
const api = window.onigiri;
const media = $('media');
const purposes = ['video','music','relax','meditation'];
const complexityLevels = ['simple','standard','advanced'];
const drawerPages = ['queue','ai','audio'];
const queueViews = ['queue','lists','history'];
const themes = {light:['ライト','Light'],dark:['ダーク','Dark'],sepia:['セピア','Sepia'],midnight:['ミッドナイト','Midnight']};
const themeOrder = Object.keys(themes);
const ambienceModes = ['rain','fire','wind'];
const toneFrequencies = [174,285,396,417,432,528,639,741,777,852,888,963];
const mixerFields = [...ambienceModes.map(name => name+'Volume'),'toneVolume'];
const defaults = {purpose:'video',complexity:'standard',drawerOpen:true,tab:'queue',queueView:'queue',language:OnigiriLocale.detect(navigator.languages?.length ? navigator.languages : navigator.language),theme:'dark',queue:[],index:-1,history:[],positions:{},lists:[],notes:[],metadata:{},presets:{}};
const fields = ['volume','fineSpeed','pitch','subtitleOffset','audioOffset','fade','fadeMs','normalize','tuning','repeat','gaplessToggle',...mixerFields,'toneFrequency','sleepMinutes','finishTrack','sessionMinutes','bellMinutes','bell','bellTone','breathing','sessionSound'];
const translatePage = OnigiriLocale.bind(document);
const items = new Map();
const subtitleSets = new Map();
const art = new Map();
const trackInfo = new Map();
let gapless, gaplessSeek = 0, gaplessAttempt = 0;
let sourceConversion, selectedAudio, configVersion = '0.9.4';
let state, config, current, generation = 0, sourceGeneration = 0, mini = false, fullScreen = false;
let soundPanel, audio, audioPending, fadePromise, timer, session, segment = [], sleepFactor = 1, replayRate, activeLan;
let saveTimeout, lastStatus = 0, lastPosition = 0, selectedTextTrack, draggedIndex;
let selectTarget, trackAnchor, tooltipTarget, tooltipTimer;
const tr = (jp,en,parameters) => OnigiriLocale.translate(state?.language || defaults.language,en,jp,parameters);
const clock = seconds => Number.isFinite(seconds) ? Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2,'0') : '0:00';
const delay = ms => new Promise(resolve => setTimeout(resolve,ms));
const limit = (value,min,max) => Math.min(max, Math.max(min,Number(value) || 0));
const value = id => $(id).type === 'checkbox' ? $(id).checked : $(id).value;
const write = (id,val) => { if ($(id).type === 'checkbox') $(id).checked = Boolean(val); else $(id).value = val; };
const status = message => { $('status').textContent = message; };
function save(immediate = false) {
  state.controls = Object.fromEntries(fields.map(id => [id,value(id)]));
  clearTimeout(saveTimeout);
  const persist = () => api.persist(state).catch(error => status(error.message));
  if (immediate) return persist();
  saveTimeout = setTimeout(persist,200);
}
function button(label, action, className) {
  const el = document.createElement('button');
  el.type = 'button';
  el.textContent = label;
  el.onclick = action;
  if (className) el.className = className;
  return el;
}
function placeFloating(panel, anchor, align = 'end') {
  if (!panel?.matches(':popover-open') || !anchor?.isConnected) return;
  const target = anchor.getBoundingClientRect(), bounds = panel.getBoundingClientRect(), gap = 6, edge = 8;
  const preferred = align === 'start' ? target.left : target.right-bounds.width;
  const left = Math.max(edge,Math.min(preferred,window.innerWidth-bounds.width-edge));
  const below = target.bottom+gap;
  const top = below+bounds.height <= window.innerHeight-edge ? below : Math.max(edge,target.top-bounds.height-gap);
  panel.style.left = left+'px';
  panel.style.top = top+'px';
}
function controlHint(control,ja,en) {
  control.dataset.tooltipJa = ja;
  control.dataset.tooltipEn = en;
  control.setAttribute('aria-label',tr(ja,en));
  control.removeAttribute('title');
  return control;
}
function prepareTooltips() {
  document.querySelectorAll('[title]').forEach(control => {
    control.dataset.tooltip = control.title;
    control.removeAttribute('title');
  });
}
function tooltipText(control) {
  return control?.dataset.tooltipJa ? tr(control.dataset.tooltipJa,control.dataset.tooltipEn) : control?.dataset.tooltip;
}
function hideTooltip() {
  clearTimeout(tooltipTimer);
  tooltipTimer = undefined;
  tooltipTarget = undefined;
  $('appTooltip').hidden = true;
}
function showTooltip(control, delayMs = 0) {
  clearTimeout(tooltipTimer);
  const text = tooltipText(control);
  if (!text || control.disabled) return hideTooltip();
  tooltipTarget = control;
  const display = () => {
    if (tooltipTarget !== control || !control.isConnected) return;
    const tooltip = $('appTooltip');
    tooltip.textContent = text;
    tooltip.hidden = false;
    const anchor = control.getBoundingClientRect(), bounds = tooltip.getBoundingClientRect(), edge = 8, gap = 7;
    const left = Math.max(edge,Math.min(anchor.left+(anchor.width-bounds.width)/2,window.innerWidth-bounds.width-edge));
    const above = anchor.top-bounds.height-gap;
    tooltip.style.left = left+'px';
    tooltip.style.top = (above >= edge ? above : Math.min(window.innerHeight-bounds.height-edge,anchor.bottom+gap))+'px';
  };
  if (delayMs > 0) tooltipTimer = setTimeout(display,delayMs);
  else display();
}
function selectEntries(select) {
  const entries = [];
  Array.from(select.children).forEach(child => {
    if (child instanceof HTMLOptGroupElement) {
      entries.push({group:child.label});
      Array.from(child.children).forEach(option => entries.push({option,index:Array.from(select.options).indexOf(option)}));
    } else entries.push({option:child,index:Array.from(select.options).indexOf(child)});
  });
  return entries;
}
function openSelect(select) {
  if (select.disabled || !select.options.length) return;
  const popup = $('selectPopover');
  if (popup.matches(':popover-open') && selectTarget === select) { popup.hidePopover(); return; }
  const host = select.closest('dialog[open]') || document.body;
  if (popup.parentElement !== host) host.append(popup);
  selectTarget = select;
  popup.replaceChildren(...selectEntries(select).map(entry => {
    if (entry.group !== undefined) return element('div',entry.group,'select-group');
    const item = button(entry.option.label,() => {
      if (entry.option.disabled) return;
      select.selectedIndex = entry.index;
      select.dispatchEvent(new Event('input',{bubbles:true}));
      select.dispatchEvent(new Event('change',{bubbles:true}));
      popup.hidePopover();
      select.focus();
    });
    item.dataset.index = entry.index;
    item.setAttribute('role','option');
    item.setAttribute('aria-selected',String(entry.index === select.selectedIndex));
    item.disabled = entry.option.disabled;
    return item;
  }));
  popup.style.width = Math.max(150,Math.min(select.getBoundingClientRect().width,window.innerWidth-16))+'px';
  if (!popup.matches(':popover-open')) popup.showPopover();
  placeFloating(popup,select,'start');
  popup.querySelector('[aria-selected=true]:not(:disabled)')?.scrollIntoView({block:'nearest'});
}
function option(label,val) { return new Option(label,val); }
function row(target,label,action,controls = []) {
  const li = document.createElement('li');
  li.append(button(label,action,'item-name'),...controls);
  target.append(li);
  return li;
}
function textInput(type = 'text', initial = '') {
  const input = document.createElement('input');
  input.type = type;
  input.value = initial;
  return input;
}
function labelled(label,input) {
  const out = document.createElement('label');
  out.append(label,input);
  return out;
}
function modal(title, ...children) {
  $('fileMenu').open = false;
  for (const popover of document.querySelectorAll(':popover-open')) popover.hidePopover();
  $('dialogTitle').textContent = title;
  $('dialogFields').replaceChildren(...children);
  $('modal').returnValue = '';
  return new Promise(resolve => {
    $('modal').addEventListener('close',() => resolve($('modal').returnValue === 'ok'),{once:true});
    $('modal').showModal();
    $('dialogFields').querySelector('input,select')?.focus();
  });
}
async function named(title,label) {
  const input = textInput();
  input.required = true;
  return await modal(title,labelled(label,input)) ? input.value.trim() : '';
}
function localSource(id) { return config.url + '/desktop/' + id + '?key=' + config.key; }
function useControls(saved) {
  const values = {...saved};
  if (Object.hasOwn(values,'ambience')) {
    for (const name of ambienceModes) {
      const id = name+'Volume';
      values[id] ??= values.ambience === name ? values.ambienceVolume ?? .45 : 0;
    }
  }
  if (Object.hasOwn(values,'tone')) values.toneVolume ??= values.tone ? 1 : 0;
  for (const id of fields) if (Object.hasOwn(values,id)) write(id,values[id]);
  syncMixer();
}
function renderFullscreen(enabled) {
  fullScreen = enabled;
  document.body.classList.toggle('theater-mode',enabled);
  $('theaterExit').hidden = !enabled || state.purpose === 'video';
  $('stageFullscreen').setAttribute('aria-pressed',enabled);
  const label = enabled ? tr('全画面を終了','Exit fullscreen') : tr('全画面','Fullscreen');
  $('stageFullscreen').dataset.tooltip = label;
  $('stageFullscreen').removeAttribute('title');
  $('stageFullscreen').setAttribute('aria-label',label);
}
function themeName(theme) { return tr(...themes[theme]); }
function nextTheme() { return themeOrder[(themeOrder.indexOf(state.theme)+1)%themeOrder.length]; }
function renderTheme() {
  const theme = themeName(state.theme);
  const label = tr('現在のテーマは{theme}です。押すと{next}に切り替わります。','Current theme is {theme}. Switch to {next}.',
    {theme,next:themeName(nextTheme())});
  document.documentElement.dataset.theme = state.theme;
  $('themeName').textContent = theme;
  $('themeToggle').dataset.tooltip = label;
  $('themeToggle').removeAttribute('title');
  $('themeToggle').setAttribute('aria-label',label);
  for (const icon of $('themeToggle').querySelectorAll('[data-theme-icon]')) icon.toggleAttribute('hidden',icon.dataset.themeIcon !== state.theme);
}
function renderMode() {
  const simple = state.complexity === 'simple';
  const drawer = !simple && !mini && state.drawerOpen;
  document.body.classList.toggle('simple',simple);
  document.body.classList.toggle('advanced-controls',state.complexity === 'advanced');
  document.body.classList.toggle('mini',mini);
  $('simpleExit').hidden = !simple || mini;
  $('mini').setAttribute('aria-pressed',mini);
  $('details').setAttribute('aria-pressed',drawer && state.tab === 'audio');
  $('details').setAttribute('aria-label',mini ? tr('通常表示','Full player') : tr('音響・調律','Sound and tuning'));
  $('details').dataset.tooltip = $('details').getAttribute('aria-label');
  $('details').removeAttribute('title');
  $('sidebar').hidden = !drawer;
  $('drawerToggle').setAttribute('aria-expanded',drawer);
  $('queueView').value = state.queueView;
  $('quickLanguage').value = state.language;
  renderFullscreen(fullScreen);
  for (const purpose of purposes) $(purpose === 'video' ? 'stage' : purpose).hidden = state.purpose !== purpose;
  for (const name of drawerPages) $(name).hidden = state.tab !== name;
  for (const name of queueViews) $(name === 'queue' ? 'queuePage' : name).hidden = state.queueView !== name;
  for (const [key,selected] of [['purpose',state.purpose],['mode',state.complexity],['tab',state.tab]]) {
    document.querySelectorAll('[data-'+key+']').forEach(el => el.setAttribute('aria-current',el.dataset[key] === selected));
  }
}
function language() {
  translatePage(state.language);
  renderTheme();
  renderMode();
  soundPanel?.relabel();
  showAIProvider();
  refreshArt();
  renderDraft();
  renderLists();
  trackControls();
  pollTimers();
  prepareTooltips();
}
function itemName(id) { return state.metadata[id]?.title || items.get(id)?.name || tr('利用できない項目','Unavailable item'); }
function move(from,to) {
  if (to < 0 || to >= state.queue.length || from === to) return;
  const [id] = state.queue.splice(from,1);
  state.queue.splice(to,0,id);
  if (state.index === from) state.index = to;
  else if (from < state.index && to >= state.index) state.index--;
  else if (from > state.index && to <= state.index) state.index++;
  if (gapless?.active) gapless.active.index = state.index;
  gapless?.schedule();
  save(); renderLists();
}
function shuffleQueue() {
  const slots = state.queue.map((_,index) => index).filter(index => index !== state.index);
  for (let i=slots.length-1;i>0;i--) {
    const a = slots[i], b = slots[Math.floor(Math.random()*(i+1))];
    [state.queue[a],state.queue[b]] = [state.queue[b],state.queue[a]];
  }
  gapless?.schedule();
  renderLists();
  save();
}
function remove(index) {
  state.queue.splice(index,1);
  if (state.index === index) state.index = -1;
  else if (state.index > index) state.index--;
  if (gapless?.active) gapless.active.index = state.index;
  gapless?.schedule();
  renderLists(); save();
}
function renderLists() {
  $('queueCount').value = tr('{count}項目','{count} items',{count:state.queue.length});
  $('shuffleQueue').disabled = state.queue.length-(state.index >= 0 ? 1 : 0) < 2;
  $('clearQueue').disabled = $('listSave').disabled = !state.queue.length;
  $('clearHistory').disabled = !state.history.length;
  for (const id of ['queueItems','listItems','historyItems','library','noteItems']) $(id).replaceChildren();
  state.queue.forEach((id,index) => {
    const li = row($('queueItems'),itemName(id),() => select(index),[
      button('↑',() => move(index,index-1)),button('↓',() => move(index,index+1)),button('×',() => remove(index))
    ]);
    li.firstElementChild.setAttribute('aria-current',index === state.index);
    li.draggable = true;
    li.ondragstart = event => { draggedIndex = index; event.dataTransfer.setData('text/plain',String(index)); };
    li.ondragend = () => { draggedIndex = undefined; };
    li.ondragover = event => event.preventDefault();
    li.ondrop = event => { if (draggedIndex !== undefined) { event.preventDefault(); move(draggedIndex,index); } };
  });
  state.lists.forEach((list,index) => row($('listItems'),list.name,() => loadList(list.ids),[
    button(tr('編集','Edit'),() => loadDraft(list.ids)),
    button('×',() => { if (confirm(tr('プレイリストを削除しますか？','Delete this playlist?'))) { state.lists.splice(index,1); save(); renderLists(); } })
  ]));
  state.history.forEach(id => row($('historyItems'),itemName(id),() => enqueue([items.get(id)],true)));
  const group = value('group');
  const groupName = id => state.metadata[id]?.[group] || tr('未設定','Unknown');
  const catalog = [...items.values()].filter(item => !item.youtube).sort((a,b) => (group === 'name' ? 0 : groupName(a.id).localeCompare(groupName(b.id))) || a.name.localeCompare(b.name));
  let previous;
  for (const item of catalog) {
    if (group !== 'name' && groupName(item.id) !== previous) {
      previous = groupName(item.id);
      const header = document.createElement('li');
      header.className = 'group';
      header.textContent = previous;
      $('library').append(header);
    }
    row($('library'),itemName(item.id),() => enqueue([item],true));
  }
  state.notes.forEach((note,index) => row($('noteItems'),clock(note.time) + ' · ' + note.text,() => {
    if (current?.id === note.id) seek(note.time);
    else enqueue([items.get(note.id)],true,note.time);
  },[button('×',() => { state.notes.splice(index,1); save(); renderLists(); })]));
  const empty = {queueItems:tr('ファイルを開くとキューに追加されます。','Open media to add it to the queue.'),
    listItems:tr('保存済みのプレイリストはありません。','No saved playlists.'),
    historyItems:tr('再生履歴はまだありません。','No playback history yet.'),library:tr('ライブラリに曲がありません。','Your library is empty.')};
  for (const [id,label] of Object.entries(empty)) if (!$(id).children.length) $(id).append(element('li',label,'empty-list'));
  $('presets').replaceChildren(option(tr('設定プリセット','Presets'),''),...Object.keys(state.presets).map(key => option(key,key)));
}
async function initializeAudio() {
  if (audioPending) return audioPending;
  const trackRate = trackInfo.get(state?.queue?.[state?.index])?.audio?.[0]?.sampleRate;
  const sampleRate = trackRate > 48000 ? Math.min(192000,trackRate) : undefined;
  audioPending = createAudioEffects(media,{sampleRate}).then(engine => {
    audio = engine;
    gapless = new GaplessAudio(engine.context,engine.input,gaplessSource,gaplessNext,gaplessTransition,gaplessEnded);
    updateAudio();
    updateAmbience();
    updateTone();
    return audio;
  }).catch(error => {
    audioPending = null;
    throw error;
  });
  return audioPending;
}
async function awakeAudio() {
  try {
    const engine = await initializeAudio();
    await engine.context.resume();
    return engine;
  } catch (error) {
    status(tr('音声処理を開始できませんでした。','Audio processing could not start.') + ' ' + error.message);
    return null;
  }
}
function updateAudio() {
  media.preservesPitch = value('pitch');
  if (!audio) { media.volume = Number(value('volume')); return; }
  media.volume = 1;
  const {context,volume,offset} = audio;
  volume.gain.setTargetAtTime(Number(value('volume')) * sleepFactor,context.currentTime,.025);
  audio.setSound(state.sound);
  audio.setPitch(Number(value('tuning')),value('normalize'));
  offset.delayTime.setTargetAtTime(limit(value('audioOffset'),0,2),context.currentTime,.03);
}
function syncMixer() {
  write('mixMusic',value('volume'));
  $('volume').style.setProperty('--fill',(100*Number(value('volume')))+'%');
  for (const id of ['mixMusic',...mixerFields]) $(id+'Level').value = Math.round(Number(value(id))*100)+'%';
}
function updateAmbience(fading = .08) {
  const levels = Object.fromEntries(ambienceModes.map(name => {
    const level = Number(value(name+'Volume'));
    return [name,(session ? (session.sound === name ? Math.max(level,.38) : 0) : level)*sleepFactor];
  }));
  audio?.setAmbienceMix(levels,fading);
}
function sound(frequency, duration) {
  const {context,mix} = audio;
  const node = context.createOscillator(), gain = context.createGain();
  node.frequency.value = frequency;
  gain.gain.value = 0;
  const now = context.currentTime;
  if (duration) {
    gain.gain.linearRampToValueAtTime(.12,now+.04);
    gain.gain.exponentialRampToValueAtTime(.001,now+duration);
  }
  node.connect(gain).connect(mix);
  node.start();
  if (duration) {
    node.stop(now+duration+.03);
    node.onended = () => { node.disconnect(); gain.disconnect(); };
  }
  return {node,gain};
}
function updateTone() {
  $('toneName').textContent = value('toneFrequency')+' Hz';
  if (!audio) return;
  const level = session ? 0 : Number(value('toneVolume'));
  const frequency = toneFrequencies.includes(Number(value('toneFrequency'))) ? Number(value('toneFrequency')) : 528;
  if (level > 0 && !audio.oscillator) audio.oscillator = sound(frequency);
  if (audio.oscillator) {
    const now = audio.context.currentTime;
    audio.oscillator.node.frequency.setTargetAtTime(frequency,now,.04);
    audio.oscillator.gain.gain.setTargetAtTime(level * .12 * sleepFactor,now,.04);
    if (!level) {
      const {node,gain} = audio.oscillator;
      node.stop(now+.25);
      node.onended = () => { node.disconnect(); gain.disconnect(); };
      audio.oscillator = null;
    }
  }
}
function playbackTime() { return gapless?.active ? gapless.position : media.currentTime; }
function playbackLength() { return gapless?.active ? gapless.duration : media.duration; }
function playbackPaused() { return !gapless?.active && media.paused; }
function pausePlayback() {
  gaplessAttempt++;
  if (gapless?.active) {
    const time = gapless.position;
    gapless.stop();
    seek(time);
  } else gapless?.stop();
  media.pause();
  rememberPosition();
  save();
  updateTime();
}
function gaplessSource(index) {
  const item = items.get(state.queue[index]);
  return item && !item.url && !item.youtube && /\.(wav|mp3|flac|ogg|opus|aac|m4a)$/i.test(item.name) ? localSource(item.id) : null;
}
function gaplessNext(index) {
  if (!value('gaplessToggle') || Number(value('fineSpeed')) !== 1 || timer?.waiting || segment.length === 2 || replayRate) return -1;
  if (value('repeat') === 'one') return index;
  if (index+1 < state.queue.length) return index+1;
  return value('repeat') === 'all' ? 0 : -1;
}
function gaplessTransition(index) {
  const old = current?.id, item = items.get(state.queue[index]);
  if (old) state.positions[old] = 0;
  if (!item) { gapless.stop(); return; }
  generation++;
  current = item;
  state.index = index;
  state.history = [item.id,...state.history.filter(id => id !== item.id)].slice(0,100);
  $('title').textContent = itemName(item.id);
  cancelSceneSearch();
  $('results').replaceChildren();
  media.onloadedmetadata = media.oncanplay = media.onerror = null;
  media.src = localSource(item.id);
  media.load();
  trackControls();
  refreshArt();
  inspectItem(item,true).catch(() => {});
  updateTime();
  renderLists();
  save();
}
function gaplessEnded() {
  if (current) state.positions[current.id] = 0;
  if (Number.isFinite(media.duration)) media.currentTime = 0;
  updateTime();
  save();
  jump(1,true);
}
function rememberPosition() {
  if (!current || !Number.isFinite(playbackLength()) || current.youtube || (!gapless?.active && media.readyState < 1)) return;
  state.positions[current.id] = media.ended ? 0 : playbackTime();
}
function fadeOld() {
  if (fadePromise) return fadePromise;
  const milliseconds = limit(value('fadeMs'),0,1500);
  if (!audio || playbackPaused() || !value('fade') || !milliseconds) return Promise.resolve();
  const time = audio.context.currentTime, gain = audio.fade.gain;
  gain.cancelScheduledValues(time);
  gain.setValueAtTime(gain.value,time);
  gain.linearRampToValueAtTime(0,time + milliseconds/1000);
  fadePromise = delay(milliseconds).finally(() => { fadePromise = null; });
  return fadePromise;
}
async function select(index,{reset = false,manual = true,position,autoplay = true,converted = false,audioStream = null} = {}) {
  const item = items.get(state.queue[index]);
  if (!item) return;
  const revision = ++generation;
  sourceConversion?.abort();
  $('retry').hidden = true;
  status(tr('読み込み中…','Loading…'));
  if (autoplay && !item.youtube) await awakeAudio();
  if (revision !== generation) return;
  if (manual) await fadeOld();
  if (revision !== generation) return;
  if (state.queue[index] !== item.id) index = state.queue.indexOf(item.id);
  rememberPosition();
  gaplessAttempt++;
  gapless?.stop();
  media.pause();
  audio?.clearReverb();
  $('embed').hidden = true;
  $('embed').removeAttribute('src');
  media.onloadedmetadata = media.oncanplay = media.onerror = null;
  media.removeAttribute('src');
  media.load();
  current = item;
  sourceGeneration = revision;
  selectedAudio = audioStream;
  state.index = index;
  segment = [];
  replayRate = undefined;
  selectedTextTrack = undefined;
  $('title').textContent = itemName(item.id);
  $('convertDesktop').hidden = converted || !state.integrations?.convert || Boolean(item.youtube || item.url);
  const retry = async (options = {}) => {
    const slot = state.queue[state.index] === item.id ? state.index : state.queue.indexOf(item.id);
    return slot >= 0 && select(slot,{converted,audioStream,position,autoplay,...options});
  };
  $('retry').onclick = () => retry().catch(error => status(error.message));
  $('external').hidden = !item.youtube;
  cancelSceneSearch();
  $('results').replaceChildren();
  $('caption').textContent = '';
  $('placeholder').hidden = Boolean(item.youtube || !item.videoHint);
  if (reset) setSpeed(1);
  if (audio) {
    const time = audio.context.currentTime;
    audio.fade.gain.cancelScheduledValues(time);
    audio.fade.gain.setValueAtTime(1,time);
  }
  state.history = [item.id,...state.history.filter(id => id !== item.id)].slice(0,100);
  renderLists();
  refreshArt();
  save();
  if (item.youtube) {
    media.hidden = true;
    $('embed').hidden = item.embeddable === false;
    if (!$('embed').hidden) $('embed').src = config.url + '/youtube/' + item.youtube + '?autoplay=' + Number(autoplay);
    status(tr('再生操作はYouTubeプレイヤー内で行えます。','Use the controls in the YouTube player.'));
    updateTime();
    return;
  }
  media.hidden = false;
  let source = item.url || localSource(item.id);
  if (converted && !item.url) {
    source += '&converted=1'+(audioStream === null ? '' : '&audio='+audioStream);
    sourceConversion = new AbortController();
    status(tr('互換形式に変換中…','Preparing a compatible copy…'));
    try {
      const response = await fetch(source,{method:'HEAD',signal:sourceConversion.signal});
      if (revision !== generation) return;
      if (!response.ok) throw Error('HTTP '+response.status);
    } catch (error) {
      if (revision !== generation) return;
      $('retry').hidden = false;
      status(tr('変換できませんでした。FFmpegの設定を確認してください。','Conversion failed. Check FFmpeg settings.')+' '+error.message);
      return;
    }
  }
  setSourceRate();
  media.onloadedmetadata = () => {
    if (sourceGeneration !== revision || revision !== generation) return;
    if (!gapless?.active) seek(position ?? state.positions[item.id] ?? 0);
    state.metadata[item.id] = {...state.metadata[item.id], duration:Number.isFinite(media.duration) ? media.duration : (state.metadata[item.id]?.duration || 0)};
    trackControls();
    refreshArt();
    updateTime();
    save();
  };
  media.oncanplay = () => { if (revision === generation) status(''); };
  media.onerror = () => {
    if (revision !== generation) return;
    if (!converted && !item.url && state.integrations?.convert && media.error?.code === 4 && state.queue.includes(item.id)) {
      retry({manual:false,converted:true});
      return;
    }
    status(tr('読み込めませんでした。','Could not load media.') + ' ' + (media.error?.message || ''));
    $('retry').hidden = false;
  };
  media.src = source;
  gaplessSeek = position ?? state.positions[item.id] ?? 0;
  if (autoplay) play(revision);
  if (!item.url) inspectItem(item,true).catch(() => {});
}
async function play(revision = generation) {
  if (!current) { if (state.queue.length) return select(Math.max(0,state.index)); return open(); }
  if (current.youtube) return;
  const attempt = ++gaplessAttempt;
  await awakeAudio();
  if (revision !== generation || attempt !== gaplessAttempt) return;
  updateAudio();
  if (gapless && value('gaplessToggle') && Number(value('fineSpeed')) === 1 && !replayRate && gaplessSource(state.index)) {
    const offset = media.readyState >= 1 ? media.currentTime : gaplessSeek;
    const started = await gapless.start(state.index,offset);
    if (attempt !== gaplessAttempt || revision !== generation) return;
    if (started) { updateTime(); return; }
  }
  try { await media.play(); }
  catch (error) {
    if (error.name === 'AbortError' || revision !== generation) return;
    status(error.message);
    $('retry').hidden = false;
  }
}
function toggle() { if (playbackPaused()) play(); else pausePlayback(); }
function stop() {
  generation++;
  sourceConversion?.abort();
  pausePlayback();
  audio?.clearReverb();
  seek(0);
  if (current?.youtube) $('embed').removeAttribute('src');
  rememberPosition();
  save();
}
function clearCurrent() {
  generation++;
  sourceConversion?.abort();
  pausePlayback();
  gapless?.stop();
  if (gapless?.active) gapless.active.index = -1;
  gapless?.schedule();
  audio?.clearReverb();
  media.removeAttribute('src');
  media.querySelectorAll('track').forEach(track => track.remove());
  media.load();
  $('embed').removeAttribute('src');
  $('embed').hidden = true;
  current = null;
  state.index = -1;
  segment = [];
  selectedAudio = null;
  selectedTextTrack = null;
  $('retry').hidden = true;
  $('convertDesktop').hidden = true;
  $('external').hidden = true;
  refreshArt();
  renderLists();
  renderNotes();
  renderCues();
  updateTime();
  save();
}
function seek(time) {
  if (gapless?.active) {
    const offset = limit(time,0,gapless.duration);
    gapless.start(state.index,offset).then(ok => { if (!ok && Number.isFinite(media.duration)) media.currentTime = offset; });
  } else if (Number.isFinite(media.duration)) media.currentTime = limit(time,0,media.duration);
}
function jump(step, natural = false) {
  if (natural && timer?.waiting) return finishSleep();
  if (natural && value('repeat') === 'one') return select(state.index,{manual:false,position:0});
  let index = state.index + step;
  if (step < 0 && playbackTime() > 3) return seek(0);
  if (value('repeat') === 'all' && state.queue.length) index = (index + state.queue.length) % state.queue.length;
  if (index >= 0 && index < state.queue.length) select(index,{manual:!natural,position:natural ? 0 : undefined});
}
function enqueue(list, reset, position) {
  const entries = list.filter(Boolean);
  if (!entries.length) return;
  for (const item of entries) items.set(item.id,item);
  inspectCatalog(entries.slice(0,120)).then(renderLists);
  const index = state.queue.length;
  state.queue.push(...entries.map(item => item.id));
  return select(index,{reset,position});
}
async function open() {
  const entries = await api.open();
  if (entries.length) enqueue(entries,entries.length === 1);
}
function loadList(ids) {
  state.queue = ids.filter(id => items.has(id));
  if (state.queue.length) select(0,{reset:true});
  else { renderLists(); save(); }
}
function setSourceRate() { media.playbackRate = limit(value('fineSpeed'),.25,3); }
function setSpeed(speed) {
  speed = limit(speed,.25,3);
  write('fineSpeed',speed);
  $('speed').value = String(speed).replace(/^0\./,'.');
  const wasGapless = Boolean(gapless?.active);
  if (wasGapless && speed !== 1) pausePlayback();
  setSourceRate();
  if (wasGapless && speed !== 1) play();
}
function refreshArt() {
  const cover = art.get(current?.id);
  const name = current ? itemName(current.id) : '';
  const hasVideo = Boolean(media.videoWidth || current?.youtube);
  $('artwork').hidden = !cover || Boolean(media.videoWidth) || Boolean(current?.youtube);
  for (const id of ['artwork','musicArtwork','transportArtwork']) {
    if (cover) $(id).src = cover;
    else $(id).removeAttribute('src');
    if (id !== 'artwork') $(id).hidden = !cover;
  }
  $('stage').classList.toggle('is-playing-video',hasVideo);
  $('placeholder').hidden = Boolean(current?.youtube || media.videoWidth || cover);
  $('stageTitle').textContent = $('musicTitle').textContent = name || tr('再生するメディアを選択','Ready to play');
  $('title').textContent = name || '—';
  $('title').title = name;
  $('stageHint').hidden = Boolean(current);
  $('stageOpen').hidden = Boolean(current);
  $('stageChip').textContent = current && !hasVideo ? tr('音楽','Music') : tr('動画','Video');
  $('transportSymbol').textContent = current && !hasVideo ? '♫' : '▣';
  $('trackSource').hidden = !current;
  $('trackSource').textContent = current?.youtube ? 'YouTube' : current?.url ? tr('ネットワーク','Network') : tr('ローカル','Local library');
  const metadata = state.metadata[current?.id];
  $('trackMeta').textContent = $('musicMeta').textContent = [metadata?.artist,metadata?.album].filter(Boolean).join(' · ');
}
function timestamp(raw) {
  return raw.trim().replace(',','.').split(':').reduce((total,part) => total * 60 + Number(part),0);
}
function parseSubtitles(text, name) {
  const cues = [];
  if (/\.lrc$/i.test(name)) {
    const offset = Number(text.match(/\[offset:([+-]?\d+)\]/i)?.[1] || 0) / 1000;
    for (const line of text.split(/\r?\n/)) {
      const times = [...line.matchAll(/\[(\d+:\d+(?:\.\d+)?)\]/g)];
      if (times.length) for (const time of times) cues.push({startTime:Math.max(0,timestamp(time[1])+offset),text:line.slice(times.at(-1).index+times.at(-1)[0].length).trim()});
    }
    cues.sort((a,b) => a.startTime-b.startTime);
    cues.forEach((cue,index) => { cue.endTime = cues[index+1]?.startTime ?? cue.startTime+8; });
  } else {
    for (const block of text.replace(/\r/g,'').split(/\n\s*\n/)) {
      const lines = block.split('\n');
      const index = lines.findIndex(line => line.includes('-->'));
      if (index < 0) continue;
      const [first,last] = lines[index].split('-->').map(part => part.trim().split(/\s+/)[0]);
      const startTime = timestamp(first), endTime = timestamp(last);
      if (Number.isFinite(startTime) && endTime > startTime) cues.push({startTime,endTime,text:lines.slice(index+1).join('\n').replace(/<[^>]*>/g,'')});
    }
  }
  return cues;
}
async function inspectItem(item, cover = false) {
  if (!item || item.youtube || item.url) return;
  const info = trackInfo.get(item.id) || await api.inspect(item.id);
  trackInfo.set(item.id,info);
  state.metadata[item.id] = {...{artist:info.artist,album:info.album,title:info.title,duration:info.duration},...state.metadata[item.id]};
  if (current?.id === item.id) {
    $('title').textContent = itemName(item.id);
    trackControls();
    refreshArt();
  }
  save();
  if (cover && info.artwork !== undefined && !art.has(item.id)) {
    const image = await api.extract(item.id,info.artwork,true);
    if (art.has(item.id)) return;
    art.set(item.id,image);
    if (current?.id === item.id) refreshArt();
  }
}
async function inspectCatalog(entries) {
  for (let index=0; index<entries.length; index+=3) {
    const result = await Promise.allSettled(entries.slice(index,index+3).map(item => inspectItem(item)));
    if (result.every(entry => entry.status === 'rejected' && /ffprobe is unavailable/.test(entry.reason?.message))) break;
  }
}
function trackControls() {
  $('chapterMarks').replaceChildren();
  if (!current) {
    for (const id of ['subtitleTrack','audioTrack','chapters']) $(id).replaceChildren(option('—',''));
    return;
  }
  const tracks = Array.from(media.textTracks), external = subtitleSets.get(current.id) || [], info = trackInfo.get(current.id);
  const previous = $('subtitleTrack').value;
  $('subtitleTrack').replaceChildren(option(tr('オフ','Off'),''),...external.map((track,i) => option(track.name,'e'+i)),...tracks.flatMap((track,i) => track.kind === 'chapters' ? [] : [option(track.label || track.language || String(i+1),'n'+i)]),...(info?.subtitles || []).map(track => option(track.name,'f'+track.index)));
  $('subtitleTrack').value = Array.from($('subtitleTrack').options).some(entry => entry.value === previous) ? previous : (external.length ? 'e0' : '');
  for (const track of tracks) if (track.kind === 'chapters') track.mode = 'hidden';
  const chapterCues = tracks.filter(track => track.kind === 'chapters').flatMap(track => Array.from(track.cues || []));
  const chapters = chapterCues.length ? chapterCues.map(cue => ({name:cue.text,time:cue.startTime})) : info?.chapters || [];
  $('chapters').replaceChildren(option('—',''),...chapters.map(cue => option(cue.name,cue.time)));
  const duration = playbackLength();
  for (const chapter of chapters) {
    if (!(chapter.time > 0 && chapter.time < duration)) continue;
    const mark = document.createElement('span');
    mark.style.left = (100*chapter.time/duration)+'%';
    $('chapterMarks').append(mark);
  }
  const audioTracks = Array.from(media.audioTracks || []);
  const alternatives = (info?.audio || []).map(track => option(track.name,'f'+track.index));
  $('audioTrack').replaceChildren(...(audioTracks.length > 1 ? audioTracks.map((track,i) => option(track.label || track.language || String(i+1),'n'+i)) :
    state.integrations?.convert && alternatives.length > 1 ? alternatives : [option(info?.audio?.[0]?.name || '—','')]));
  if (selectedAudio !== null && selectedAudio !== undefined && alternatives.length > 1 && audioTracks.length <= 1) $('audioTrack').value = 'f'+selectedAudio;
  else if (audioTracks.length > 1) $('audioTrack').value = 'n'+Math.max(0,audioTracks.findIndex(track => track.enabled));
  $('audioTrack').disabled = $('audioTrack').options.length < 2;
  $('chapters').disabled = $('chapters').options.length < 2;
  updateTextTrack();
}
function updateTextTrack() {
  const selection = value('subtitleTrack');
  selectedTextTrack = selection.startsWith('n') ? media.textTracks[Number(selection.slice(1))] : undefined;
  for (const track of media.textTracks) if (track.kind !== 'chapters') track.mode = track === selectedTextTrack ? 'hidden' : 'disabled';
  showCaption();
}
function cues() {
  const selection = value('subtitleTrack');
  if (selection.startsWith('e')) return subtitleSets.get(current?.id)?.[Number(selection.slice(1))]?.cues || [];
  return Array.from(selectedTextTrack?.cues || []);
}
function showCaption() {
  const time = playbackTime() - Number(value('subtitleOffset'));
  const entries = cues();
  const active = entries.filter(cue => cue.startTime <= time && cue.endTime > time);
  const caption = active.map(cue => cue.text).join('\n');
  if ($('caption').textContent !== caption) $('caption').textContent = caption;
  if (state.purpose !== 'music') return;
  const next = entries.find(cue => cue.startTime > time);
  const upcoming = next?.text || (entries.length ? '' : tr('字幕やLRCを読み込むと、ここに歌詞が表示されます。','Load a subtitle or LRC file to see lyrics here.'));
  const activeLine = $('musicLyrics').firstElementChild;
  if (activeLine?.textContent !== caption || activeLine?.nextElementSibling?.textContent !== upcoming) {
    const highlight = element('div',caption,'lyric-active');
    highlight.hidden = !caption;
    $('musicLyrics').replaceChildren(highlight,element('div',upcoming));
  }
}
function replay() {
  const time = playbackTime() - Number(value('subtitleOffset'));
  const cue = cues().filter(entry => entry.startTime < time-.08).at(-1);
  if (!cue) return;
  const offset = Number(value('subtitleOffset'));
  if (gapless?.active) pausePlayback();
  seek(cue.startTime+offset);
  replayRate = {end:cue.endTime+offset};
  media.playbackRate = Math.min(.75,Number(value('fineSpeed')));
  play();
}
function updateTime() {
  const available = Boolean(current && !current.youtube);
  for (const id of ['seek','volume','speed','stop']) $(id).disabled = Boolean(current?.youtube);
  $('clearCurrent').disabled = !current;
  $('play').disabled = Boolean(current?.youtube);
  const icon = playbackPaused() ? '▶' : '⏸';
  if ($('play').textContent !== icon) $('play').textContent = icon;
  $('play').setAttribute('aria-pressed',!playbackPaused());
  $('position').value = clock(playbackTime());
  $('duration').value = clock(playbackLength());
  $('seek').max = Number.isFinite(playbackLength()) ? playbackLength() : 1;
  $('seek').value = playbackTime();
  $('seek').style.setProperty('--fill',(100*limit(playbackTime()/Number($('seek').max),0,1))+'%');
  if (segment.length === 2 && playbackTime() >= segment[1]) seek(segment[0]);
  if (replayRate && playbackTime() >= replayRate.end) { replayRate = undefined; setSourceRate(); }
  showCaption();
  const now = Date.now();
  if (now - lastStatus > 300) {
    lastStatus = now;
    api.state({title:current ? itemName(current.id) : '',time:playbackTime(),duration:Number.isFinite(playbackLength()) ? playbackLength() : 0,
      playing:available && !playbackPaused(),volume:Number(value('volume')),external:Boolean(current?.youtube)}).catch(console.error);
  }
  if (available && !playbackPaused() && now-lastPosition > 3500) { lastPosition = now; rememberPosition(); save(); }
}
function finishSleep() {
  timer = null;
  $('sleepStatus').value = '';
  stop();
  for (const id of mixerFields) write(id,0);
  sleepFactor = 1;
  syncMixer();
  updateAmbience(.4);
  updateTone();
  updateAudio();
  if (!session) api.awake(false);
  save();
}
function endSession() {
  const ending = session;
  if (!ending) return;
  session = null;
  const ring = value('bell');
  if (ring) sound(value('bellTone') ? Number(value('toneFrequency')) : 660,1.6);
  updateAmbience(.35);
  updateTone();
  pollTimers();
  if (!timer) api.awake(false);
}
function pollTimers() {
  const now = Date.now();
  if (timer) {
    const remaining = Math.max(0,(timer.end-now)/1000);
    $('sleepStatus').value = timer.waiting ? tr('曲の終了待ち','Waiting for track to finish') : clock(remaining);
    if (remaining === 0 && value('finishTrack') && !playbackPaused() && !current?.youtube) { timer.waiting = true; gapless?.schedule(); }
    else if (remaining === 0) finishSleep();
    else if (!value('finishTrack')) {
      sleepFactor = Math.min(1,remaining/8);
      updateAudio();
      updateAmbience();
      updateTone();
    }
  }
  if (session) {
    if (now >= session.end) return endSession();
    if (session.interval && now >= session.next) {
      session.next += (Math.floor((now-session.next)/session.interval)+1)*session.interval;
      sound(value('bellTone') ? Number(value('toneFrequency')) : 660,1.2);
    }
  }
  const guided = session && value('breathing');
  const inhale = guided && (now-session.start)%8000 < 4000;
  $('breathCircle').dataset.phase = guided ? (inhale ? 'inhale' : 'exhale') : '';
  $('breath').hidden = Boolean(session && !guided);
  const instruction = guided ? (inhale ? tr('吸う','Breathe in') : tr('吐く','Breathe out')) : tr('準備完了','Ready');
  if ($('breath').textContent !== instruction) $('breath').textContent = instruction;
  const countdown = clock(session ? (session.end-now)/1000 : limit(value('sessionMinutes'),.1,720)*60);
  if ($('sessionStatus').value !== countdown) $('sessionStatus').value = countdown;
}
async function openUrl() {
  const input = textInput('url');
  input.required = true;
  if (!await modal(tr('URLを開く','Open URL'),labelled('HTTPS URL',input))) return;
  try {
    const url = new URL(input.value);
    if (url.protocol !== 'https:' || url.username || url.password) throw Error();
    const isYouTube = ['www.youtube.com','youtube.com','m.youtube.com','youtu.be','www.youtube-nocookie.com'].includes(url.hostname);
    const youtube = isYouTube ? (url.searchParams.get('v') || url.pathname.split('/').at(-1)) : null;
    if (isYouTube && !/^[\w-]{11}$/.test(youtube)) throw Error();
    const item = youtube ? {id:'yt-'+youtube,name:'YouTube · '+youtube,youtube}
      : {id:'url-'+crypto.randomUUID(),name:decodeURIComponent(url.pathname.split('/').at(-1)) || url.hostname,url:url.href};
    state.external = {...state.external,[item.id]:item};
    enqueue([item],true);
  } catch { status(tr('有効なHTTPSメディアURLを入力してください。','Enter a valid HTTPS media URL.')); }
}
function qrImage(text) {
  const qr = qrcode(0,'M');
  qr.addData(text);
  qr.make();
  const canvas = document.createElement('canvas'), count = qr.getModuleCount(), scale = 5;
  canvas.width = canvas.height = (count+8)*scale;
  canvas.setAttribute('aria-label',tr('接続URLのQRコード','QR code for connection URL'));
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0,0,canvas.width,canvas.height);
  context.fillStyle = '#000';
  for (let y=0;y<count;y++) for (let x=0;x<count;x++) if (qr.isDark(y,x)) context.fillRect((x+4)*scale,(y+4)*scale,scale,scale);
  return canvas;
}
async function sharing() {
  const [networks,liveFiles] = await Promise.all([api.interfaces(),api.files()]);
  const liveIds = new Set(liveFiles.map(item => item.id));
  const activeIds = new Set([...state.queue,...state.lists.flatMap(list => list.ids),...(current ? [current.id] : [])]);
  let libraryChanged = false;
  for (const item of liveFiles) items.set(item.id,item);
  for (const [id,item] of [...items]) {
    if (!item.youtube && !item.url && !liveIds.has(id)) {
      items.delete(id);
      libraryChanged = true;
    } else if (item.youtube && !activeIds.has(id)) {
      items.delete(id);
      if (state.external?.[id]) {
        const external = {...state.external};
        delete external[id];
        state.external = external;
        libraryChanged = true;
      }
    }
  }
  const nextShared = config.shared.filter(id => items.has(id));
  if (nextShared.length !== config.shared.length) {
    config.shared = nextShared;
    config.subtitleShares = config.subtitleShares.filter(id => nextShared.includes(id));
    await api.share(config.shared,config.subtitleShares);
  }
  if (libraryChanged) { renderLists(); await save(true); }
  const network = document.createElement('select');
  network.replaceChildren(option(tr('オフ','Off'),''),...networks.map(address => option(address,address)));
  network.value = activeLan?.address || '';
  const files = [...items.values()].filter(item => !item.url);
  const checks = new Map(files.map(item => {
    const check = textInput('checkbox');
    check.checked = config.shared.includes(item.id);
    return [item.id,check];
  }));
  const subtitleChecks = new Map();
  const shareRows = files.map(item => {
    const line = document.createElement('div');
    line.className = 'row';
    line.append(labelled(item.name,checks.get(item.id)));
    if (subtitleSets.get(item.id)?.length) {
      const check = textInput('checkbox');
      check.checked = config.subtitleShares.includes(item.id);
      subtitleChecks.set(item.id,check);
      line.append(labelled(tr('字幕も共有','Share subtitles'),check));
    }
    return line;
  });
  const picker = document.createElement('select');
  const folders = new Map(files.filter(item => item.folderId).map(item => [item.folderId,item.folder]));
  const folderOptions = element('optgroup');
  folderOptions.label = tr('フォルダ','Folders');
  for (const [id,name] of folders) folderOptions.append(option(name,'folder:'+id));
  const lists = element('optgroup');
  lists.label = tr('プレイリスト','Playlists');
  state.lists.forEach((list,index) => lists.append(option(list.name,String(index))));
  picker.replaceChildren(option(tr('項目を選択','Select items'),''),option(tr('キュー','Queue'),'queue'),
    option(tr('ライブラリ全体','Entire library'),'library'),folderOptions,lists);
  picker.onchange = () => {
    if (!picker.value) return;
    const choice = picker.value;
    const ids = choice === 'queue' ? state.queue : choice === 'library' ? files.map(item => item.id) :
      choice.startsWith('folder:') ? files.filter(item => item.folderId === choice.slice(7)).map(item => item.id) : state.lists[Number(choice)].ids;
    for (const [id,check] of checks) check.checked = ids.includes(id);
  };
  const connection = document.createElement('div');
  connection.className = 'lan-card';
  connection.hidden = !activeLan;
  const devices = document.createElement('div');
  const updateDevices = async () => {
    devices.replaceChildren();
    for (const device of await api.devices()) {
      const line = document.createElement('div');
      line.className = 'row';
      const check = textInput('checkbox');
      check.checked = device.control;
      check.onchange = () => api.permission(device.id,check.checked);
      line.append(device.id,labelled(tr('ホスト操作','Host control'),check),button(tr('解除','Revoke'),async () => {
        await api.permission(device.id,null);
        updateDevices();
      }));
      devices.append(line);
    }
  };
  if (activeLan) {
    const body = element('div');
    body.append(element('div',tr('ペアリングコード','Pairing code')),element('strong',activeLan.code,'lan-code'),
      element('code',activeLan.url),element('br'),
      button(tr('接続端末を更新','Refresh paired devices'),updateDevices));
    connection.append(qrImage(activeLan.url),body);
    updateDevices();
  }
  const shareList = element('div',null,'share-list');
  shareList.append(...shareRows);
  if (!await modal(tr('ブラウザ・LAN共有','Browser and LAN sharing'),labelled(tr('ネットワーク','Network'),network),
      connection,devices,labelled(tr('共有リスト','Share list'),picker),shareList)) return;
  config.shared = [...checks].filter(([,check]) => check.checked).map(([id]) => id);
  config.subtitleShares = [...subtitleChecks].filter(([id,check]) => check.checked && config.shared.includes(id)).map(([id]) => id);
  await save(true);
  await api.share(config.shared,config.subtitleShares);
  if (network.value !== (activeLan?.address || '')) {
    activeLan = await api.lan(network.value);
    $('sharing').setAttribute('aria-pressed',Boolean(activeLan));
    if (activeLan) return sharing();
  }
  $('sharing').setAttribute('aria-pressed',Boolean(activeLan));
}
function exportCues(asLrc) {
  const entries = cues();
  if (!entries.length) return;
  const output = entries.map(cue => {
    if (!asLrc) return cue.text;
    const seconds = (cue.startTime % 60).toFixed(2).padStart(5,'0');
    return '['+String(Math.floor(cue.startTime/60)).padStart(2,'0')+':'+seconds+']'+cue.text.replace(/\n/g,' ');
  }).join('\n');
  const url = URL.createObjectURL(new Blob([output],{type:'text/plain;charset=utf-8'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'onigiri-' + (asLrc ? 'lyrics.lrc' : 'transcript.txt');
  link.click();
  setTimeout(() => URL.revokeObjectURL(url),2000);
}
function wire() {
  trackAnchor = $('cc');
  const popovers = [[$('lanPopover'),$('lanButton'),'end'],[$('trackTools'),$('cc'),'end']];
  for (const [panel,anchor,align] of popovers) {
    panel.addEventListener('beforetoggle',event => {
      if (event.newState === 'open') panel.style.visibility = 'hidden';
    });
    panel.addEventListener('toggle',event => {
      if (event.newState === 'open') placeFloating(panel,panel === $('trackTools') ? trackAnchor : anchor,align);
      panel.style.visibility = '';
    });
  }
  const reposition = event => {
    for (const [panel,anchor,align] of popovers) {
      if (panel.matches(':popover-open')) placeFloating(panel,panel === $('trackTools') ? trackAnchor : anchor,align);
    }
    const popup = $('selectPopover');
    if (popup.matches(':popover-open') && (!event || (event.target !== popup && !popup.contains(event.target)))) {
      placeFloating(popup,selectTarget,'start');
    }
    if (tooltipTarget && !$('appTooltip').hidden) showTooltip(tooltipTarget);
  };
  window.addEventListener('resize',() => reposition());
  document.addEventListener('scroll',reposition,true);
  document.addEventListener('mousedown',event => {
    const select = event.target.closest?.('select');
    if (select && event.button === 0) event.preventDefault();
  },true);
  document.addEventListener('click',event => {
    const select = event.target.closest?.('select');
    if (!select) return;
    event.preventDefault();
    openSelect(select);
  },true);
  document.addEventListener('pointerdown',event => {
    const popup = $('selectPopover');
    if (popup.matches(':popover-open') && !popup.contains(event.target) && event.target.closest?.('select') !== selectTarget) {
      popup.hidePopover();
    }
  },true);
  document.addEventListener('keydown',event => {
    const popup = $('selectPopover');
    if (popup.matches(':popover-open')) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        const anchor = selectTarget;
        popup.hidePopover();
        anchor?.focus();
        return;
      }
      const options = Array.from(popup.querySelectorAll('[role=option]:not(:disabled)'));
      const index = options.indexOf(document.activeElement);
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? options.length-1 :
        event.key === 'ArrowDown' ? Math.min(options.length-1,index+1) : event.key === 'ArrowUp' ? Math.max(0,index-1) : -1;
      if (next >= 0) { event.preventDefault(); options[next]?.focus(); }
      return;
    }
    const select = event.target.closest?.('select');
    if (select && ['Enter',' ','ArrowDown','ArrowUp'].includes(event.key)) {
      event.preventDefault();
      openSelect(select);
    }
  },true);
  $('selectPopover').addEventListener('toggle',event => {
    if (event.newState === 'closed') {
      selectTarget = undefined;
      if ($('selectPopover').parentElement !== document.body) document.body.append($('selectPopover'));
    }
  });
  document.addEventListener('pointerover',event => {
    const control = event.target.closest?.('[data-tooltip],[data-tooltip-ja]');
    if (control && control !== tooltipTarget && !control.contains(event.relatedTarget)) showTooltip(control,380);
  });
  document.addEventListener('pointerout',event => {
    const control = event.target.closest?.('[data-tooltip],[data-tooltip-ja]');
    if (control && !control.contains(event.relatedTarget)) hideTooltip();
  });
  document.addEventListener('focusin',event => {
    const control = event.target.closest?.('[data-tooltip],[data-tooltip-ja]');
    if (control) showTooltip(control,0);
  });
  document.addEventListener('focusout',event => { if (tooltipTarget?.contains(event.target)) hideTooltip(); });
  document.addEventListener('pointerdown',hideTooltip);
  $('cc').addEventListener('pointerdown',() => { trackAnchor = $('cc'); });
  const chooseLevel = level => {
    state.complexity = level;
    if (level === 'advanced') document.querySelector('.audio-extra').open = true;
    renderMode();
    save();
  };
  const showAudio = () => {
    state.drawerOpen = true;
    state.tab = 'audio';
    renderMode();
    save();
  };
  const fullscreen = () => document.fullscreenElement ? document.exitFullscreen() : api.fullscreen(!fullScreen);
  const actions = {
    open,stageOpen:open,openFolder:async () => {
      $('fileMenu').open = false;
      const entries = await api.openFolder();
      if (!entries.length) return;
      enqueue(entries,false);
    },url:openUrl,play:toggle,stop,clearCurrent,previous:() => jump(-1),next:() => jump(1),retry:() => select(state.index),
    convertDesktop:() => select(state.index,{converted:true,position:playbackTime()}),
    external:() => api.youtube(current.youtube),browser:() => { $('lanPopover').hidePopover(); return api.browser(); },sharing,
    fullscreen,stageFullscreen:fullscreen,theaterExit:fullscreen,
    drawerToggle:() => { state.drawerOpen = !state.drawerOpen; renderMode(); save(); },
    exitSimple:() => { chooseLevel('standard'); $('complexity').querySelector('[data-mode=standard]').focus(); },
    expandSimple:() => { chooseLevel('advanced'); $('complexity').querySelector('[data-mode=advanced]').focus(); },
    details:() => {
      if (mini) { mini = false; api.mini(false); renderMode(); }
      else if (state.drawerOpen && state.tab === 'audio') { state.drawerOpen = false; renderMode(); save(); }
      else showAudio();
    },
    musicEffects:() => { if (state.complexity === 'simple') chooseLevel('standard'); showAudio(); },
    mini:() => { mini = !mini; api.mini(mini); renderMode(); },
    darken:() => { $('dimOverlay').hidden = false; $('dimOverlay').focus(); },
    dimOverlay:() => { $('dimOverlay').hidden = true; },
    clearQueue:() => { state.queue = []; clearCurrent(); },
    clearHistory:() => { state.history = []; state.positions = {}; renderLists(); save(); },
    shuffleQueue,
    pointA:() => { if (current && !current.youtube) { segment = [playbackTime()]; status('A · '+clock(segment[0])); } },
    pointB:() => { if (segment.length && playbackTime() > segment[0]) { segment[1] = playbackTime(); gapless?.schedule(); status('A–B · '+clock(segment[0])+' / '+clock(segment[1])); } },
    clearAB:() => { segment = []; gapless?.schedule(); status(''); },
    abShortcut:() => $(['pointA','pointB','clearAB'][segment.length]).click(),
    replay,subtitleText:() => exportCues(false),subtitleLrc:() => exportCues(true),
    settings:() => openSettings(),
    aiConnection:() => openSettings('ai'),
    showLyrics:() => { trackAnchor = $('showLyrics'); $('trackTools').showPopover(); },
    chooseSubtitle:() => { if (current) $('subtitle').click(); },
    chooseArtwork:() => { if (current) $('art').click(); },
    listSave:async () => {
      if (!state.queue.length) return;
      const name = await named(tr('プレイリストを保存','Save playlist'),tr('名前','Name'));
      if (name) { state.lists.push({name,ids:[...state.queue]}); renderLists(); save(); }
    },
    presetSave:async () => {
      const name = await named(tr('再生設定プリセット','Playback preset'),tr('名前','Name'));
      if (name) {
        state.presets[name] = {...Object.fromEntries(fields.map(id => [id,value(id)])),sound:state.sound};
        renderLists(); save();
      }
    },
    metadata:async () => {
      if (!current) return;
      const id = current.id, previous = state.metadata[id] || {};
      const artist = textInput('text',previous.artist), album = textInput('text',previous.album);
      if (await modal(tr('メディア情報','Media details'),labelled(tr('アーティスト','Artist'),artist),labelled(tr('アルバム','Album'),album))) {
        state.metadata[id] = {...previous,artist:artist.value,album:album.value};
        save(); renderLists(); refreshArt();
      }
    },
    sleepStart:() => {
      if (timer) {
        timer = null; $('sleepStatus').value = ''; sleepFactor = 1;
        updateAudio(); updateAmbience(); updateTone(); gapless?.schedule();
        if (!session) api.awake(false);
        return;
      }
      timer = {end:Date.now()+limit(value('sleepMinutes'),.1,720)*60000};
      api.awake(true); pollTimers();
    },
    sessionStart:async () => {
      if (session) return endSession();
      if (!await awakeAudio()) return;
      if (session) return;
      const start = Date.now(), interval = limit(value('bellMinutes'),0,720)*60000;
      const soundscape = value('sessionSound');
      session = {start,interval,next:start+interval,end:start+limit(value('sessionMinutes'),.1,720)*60000,sound:soundscape};
      if (soundscape === 'music') play(); else pausePlayback();
      updateAmbience();
      updateTone();
      if (value('bell')) sound(value('bellTone') ? Number(value('toneFrequency')) : 660,1.4);
      api.awake(true); pollTimers();
    }
  };
  for (const [id,action] of Object.entries(actions)) $(id).onclick = async () => {
    try { await action(); }
    catch (error) { status(error.message); }
  };
  api.onMenu(id => { if (!$('modal').open && Object.hasOwn(actions,id)) $(id).click(); });
  api.onFullscreen(renderFullscreen);
  $('modes').onclick = event => {
    const purpose = event.target.closest('[data-purpose]')?.dataset.purpose;
    if (!purpose) return;
    state.purpose = purpose;
    if (window.innerWidth <= 860) state.drawerOpen = false;
    renderMode(); refreshArt(); showCaption(); save();
  };
  $('complexity').onclick = event => {
    const level = event.target.closest('[data-mode]')?.dataset.mode;
    if (!level) return;
    chooseLevel(level);
    if (level === 'simple') $('exitSimple').focus();
  };
  $('tabs').onclick = event => {
    const tab = event.target.closest('[data-tab]')?.dataset.tab;
    if (tab) { state.tab = tab; renderMode(); save(); }
  };
  $('queueView').onchange = () => { state.queueView = value('queueView'); renderMode(); save(); };
  $('themeToggle').onclick = () => { state.theme = nextTheme(); renderTheme(); save(true); };
  $('quickLanguage').onchange = () => { state.language = value('quickLanguage'); language(); save(); };
  $('mixMusic').oninput = () => { write('volume',value('mixMusic')); syncMixer(); updateAudio(); save(); };
  document.addEventListener('click',event => { if (!$('fileMenu').contains(event.target)) $('fileMenu').open = false; });
  for (const id of fields) $(id).addEventListener('input',async () => {
    if (id === 'gaplessToggle' && gapless?.active && !value(id)) { pausePlayback(); play(); }
    if (id === 'repeat') gapless?.schedule();
    if (id === 'fineSpeed') {
      if (!$('fineSpeed').validity.valid || !$('fineSpeed').value) return;
      setSpeed(value(id));
    }
    if (id === 'volume' || mixerFields.includes(id)) syncMixer();
    if (mixerFields.includes(id) && (audio || (Number(value(id)) > 0 && await awakeAudio()))) {
      updateAmbience(); updateTone();
    }
    updateAudio(); showCaption(); save();
  });
  $('toneFrequency').addEventListener('input',updateTone);
  $('speed').onchange = () => { setSpeed(value('speed')); save(); };
  $('seek').oninput = () => seek(value('seek'));
  $('group').onchange = renderLists;
  $('presets').onchange = async () => {
    const preset = state.presets[value('presets')];
    if (!preset) return;
    useControls(preset);
    state.sound = OnigiriSound.migrate(preset.sound,preset.bass,preset.mid,preset.treble);
    soundPanel.replace(state.sound);
    setSpeed(value('fineSpeed'));
    if (await awakeAudio()) { updateAudio(); updateAmbience(); updateTone(); }
    save();
  };
  $('subtitle').onchange = async event => {
    const id = current?.id;
    if (!id) return;
    const tracks = subtitleSets.get(id) || [];
    for (const file of event.target.files) tracks.push({name:file.name,cues:parseSubtitles(await file.text(),file.name)});
    subtitleSets.set(id,tracks);
    state.subtitles = Object.fromEntries(subtitleSets);
    save(true);
    trackControls();
    if (tracks.length && current?.id === id) { $('subtitleTrack').value = 'e' + (tracks.length-1); updateTextTrack(); }
    event.target.value = '';
  };
  $('subtitleTrack').onchange = async () => {
    const selection = value('subtitleTrack'), item = current;
    if (!selection.startsWith('f') || !item) { updateTextTrack(); return; }
    const stream = Number(selection.slice(1));
    try {
      const text = await api.extract(item.id,stream,false);
      const name = trackInfo.get(item.id)?.subtitles.find(track => track.index === stream)?.name || selection;
      storeSubtitle(item.id,'MKV · '+name,parseSubtitles(text,'track.vtt'),true);
    } catch (error) { status(error.message); }
  };
  $('audioTrack').onchange = () => {
    const track = value('audioTrack');
    if (track.startsWith('f')) select(state.index,{converted:true,audioStream:Number(track.slice(1)),position:playbackTime(),autoplay:!playbackPaused()});
    else Array.from(media.audioTracks || []).forEach((item,index) => { item.enabled = track === 'n'+index; });
  };
  $('chapters').onchange = () => { if (value('chapters') !== '') seek(value('chapters')); };
  for (const tracks of [media.textTracks,media.audioTracks].filter(Boolean)) {
    tracks.addEventListener('addtrack',trackControls);
    tracks.addEventListener('removetrack',trackControls);
  }
  $('art').onchange = event => {
    const file = event.target.files[0];
    if (!file || !current) return;
    if (art.has(current.id)) URL.revokeObjectURL(art.get(current.id));
    art.set(current.id,URL.createObjectURL(file));
    refreshArt();
    event.target.value = '';
  };
  $('notesForm').onsubmit = event => {
    event.preventDefault();
    if (!current || !value('note').trim()) return;
    state.notes.push({id:current.id,time:playbackTime(),text:value('note').trim()});
    write('note',''); renderLists(); save();
  };
  wireStudio();
  document.addEventListener('dragover',event => { if (event.dataTransfer.types.includes('Files')) event.preventDefault(); });
  document.addEventListener('drop',async event => {
    if (!event.dataTransfer.files.length) return;
    event.preventDefault();
    try {
      const entries = await api.drop();
      if (entries.length) enqueue(entries,entries.length === 1);
      else status(tr('対応するメディアファイルがありません。','No supported media files.'));
    } catch (error) { status(error.message); }
  });
  document.addEventListener('keydown',event => {
    if ($('modal').open) return;
    if (event.code === 'Escape' && fullScreen && !document.fullscreenElement && !document.querySelector(':popover-open') && $('dimOverlay').hidden) {
      event.preventDefault();
      api.fullscreen(false).catch(error => status(error.message));
      return;
    }
    if (/INPUT|BUTTON|SELECT|TEXTAREA/.test(event.target.tagName)) return;
    if (event.code === 'Space') { event.preventDefault(); toggle(); }
    if (event.code === 'KeyR') replay();
    if (event.code === 'Escape') $('dimOverlay').hidden = true;
  });
  media.addEventListener('ended',() => { rememberPosition(); save(); jump(1,true); });
  for (const type of ['timeupdate','play','pause','durationchange','ended']) media.addEventListener(type,updateTime);
  media.addEventListener('pause',() => { rememberPosition(); save(); });
  setInterval(() => { updateTime(); pollTimers(); },250);
  api.onControl(({action,value:argument}) => {
    if (action === 'volume') { write('volume',limit(argument,0,1)); syncMixer(); updateAudio(); save(); }
    else if (action === 'seek') seek(argument);
    else if (action === 'toggle') { if (current || state.queue.length) toggle(); }
    else if (action === 'previous') jump(-1);
    else if (action === 'next') jump(1);
  });
}
(async () => {
  config = await api.initial();
  configVersion = config.version || configVersion;
  state = {...defaults,...config.options};
  const formerMode = state.mode;
  delete state.mode;
  state.purpose = purposes.includes(config.options?.purpose) ? state.purpose : purposes.includes(formerMode) ? formerMode : defaults.purpose;
  state.complexity = complexityLevels.includes(config.options?.complexity) ? state.complexity : complexityLevels.includes(formerMode) ? formerMode : defaults.complexity;
  if (!queueViews.includes(state.queueView)) state.queueView = defaults.queueView;
  if (state.tab === 'lists' || state.tab === 'history') state.queueView = state.tab;
  if (!drawerPages.includes(state.tab)) state.tab = state.tab === 'notes' ? 'ai' : defaults.tab;
  if (typeof config.options?.drawerOpen !== 'boolean') state.drawerOpen = window.innerWidth > 860;
  if (!OnigiriLocale.supported(state.language)) state.language = defaults.language;
  if (!themeOrder.includes(state.theme)) state.theme = defaults.theme;
  OnigiriLocale.languageOptions($('quickLanguage'));
  if (state.draft?.entries) {
    draft = state.draft.entries;
    draftToken = state.draft.token || crypto.randomUUID();
    draftLimit = state.draft.limit || 0;
    draftSource = state.draft.source === 'youtube' ? 'youtube' : 'local';
    $('playlistSource').value = draftSource;
  }
  for (const [id,tracks] of Object.entries(state.subtitles || {})) subtitleSets.set(id,tracks);
  for (const item of [...config.files,...Object.values(state.external || {})]) items.set(item.id,item);
  useControls(state.controls);
  if (!toneFrequencies.includes(Number(value('toneFrequency')))) write('toneFrequency',528);
  $('toneName').textContent = value('toneFrequency')+' Hz';
  state.sound = OnigiriSound.migrate(state.sound,state.controls?.bass,state.controls?.mid,state.controls?.treble);
  soundPanel = mountSoundControls($('desktopSound'),state.sound,{
    translate:tr,onChange:profile => { state.sound = profile; updateAudio(); save(); }
  });
  setSpeed(value('fineSpeed'));
  if (state.complexity === 'advanced') document.querySelector('.audio-extra').open = true;
  wire();
  language();
  updateAudio();
  if (state.index >= 0 && state.queue[state.index]) select(state.index,{autoplay:false,manual:false});
})().catch(error => status(error.message));
