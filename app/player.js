'use strict';
const $ = id => document.getElementById(id);
const api = window.onigiri;
const media = $('media');
const defaults = {mode:'standard',tab:'queue',language:'ja',theme:'dark',queue:[],index:-1,history:[],positions:{},lists:[],notes:[],metadata:{},presets:{}};
const fields = ['volume','fineSpeed','pitch','subtitleOffset','audioOffset','fade','fadeMs','bass','mid','treble','normalize','tuning','repeat','gaplessToggle','ambience','ambienceVolume','tone','sleepMinutes','finishTrack','sessionMinutes','bellMinutes','bell','bellTone','breathing','sessionSound'];
const ja = new Map(Array.from(document.querySelectorAll('[data-en]'),el => [el,el.textContent]));
const items = new Map();
const subtitleSets = new Map();
const art = new Map();
const trackInfo = new Map();
let gapless, gaplessSeek = 0, gaplessAttempt = 0;
let sourceConversion, selectedAudio, configVersion = '0.9.0';
let state, config, current, generation = 0, sourceGeneration = 0, details = false, mini = false;
let audio, audioPending, fadePromise, timer, session, segment = [], sleepFactor = 1, replayRate, activeLan;
let saveTimeout, lastStatus = 0, lastPosition = 0, selectedTextTrack, draggedIndex;
const tr = (jp,en) => state?.language === 'en' ? en : jp;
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
function renderMode() {
  document.body.classList.toggle('simple',state.mode === 'simple' && !details);
  document.body.classList.toggle('mini',mini);
  $('mini').setAttribute('aria-pressed',mini);
  $('details').setAttribute('aria-pressed',details);
  $('details').textContent = mini ? tr('通常表示','Full player') : tr('詳細操作','Details');
  $('trackTools').hidden = state.mode === 'simple' && !details;
  $('advanced').hidden = state.mode !== 'advanced' && !details;
  for (const mode of ['music','relax','meditation']) $(mode).hidden = state.mode !== mode;
  document.querySelectorAll('[data-mode]').forEach(el => el.setAttribute('aria-current',el.dataset.mode === state.mode));
  document.querySelectorAll('[data-tab]').forEach(el => {
    $(el.dataset.tab).hidden = el.dataset.tab !== state.tab;
    el.setAttribute('aria-current',el.dataset.tab === state.tab);
  });
}
function language() {
  document.documentElement.lang = state.language;
  document.documentElement.dataset.theme = state.theme;
  for (const [el,japanese] of ja) el.textContent = tr(japanese,el.dataset.en);
  for (const el of document.querySelectorAll('[data-placeholder-en]')) el.placeholder = tr('例：静かな曲を25分以内で',el.dataset.placeholderEn);
  renderMode();
  renderDraft();
  renderLists();
  trackControls();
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
function remove(index) {
  state.queue.splice(index,1);
  if (state.index === index) state.index = -1;
  else if (state.index > index) state.index--;
  if (gapless?.active) gapless.active.index = state.index;
  gapless?.schedule();
  renderLists(); save();
}
function renderLists() {
  $('queueCount').value = state.queue.length + tr('項目',' items');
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
    historyItems:tr('再生履歴はまだありません。','No playback history yet.'),library:tr('ライブラリに曲がありません。','Your library is empty.')};
  for (const [id,label] of Object.entries(empty)) if (!$(id).children.length) $(id).append(element('li',label,'empty-list'));
  $('presets').replaceChildren(option(tr('設定プリセット','Presets'),''),...Object.keys(state.presets).map(key => option(key,key)));
}
async function initializeAudio() {
  if (audioPending) return audioPending;
  audioPending = createAudioEffects(media).then(engine => {
    audio = engine;
    gapless = new GaplessAudio(engine.context,engine.input,gaplessSource,gaplessNext,gaplessTransition,gaplessEnded);
    updateAudio();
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
  const {context,eq,volume,offset} = audio;
  volume.gain.setTargetAtTime(Number(value('volume')) * sleepFactor,context.currentTime,.025);
  ['bass','mid','treble'].forEach((id,index) => eq[index].gain.setTargetAtTime(Number(value(id)),context.currentTime,.025));
  audio.setPitch(Number(value('tuning')),value('normalize'));
  offset.delayTime.setTargetAtTime(limit(value('audioOffset'),0,2),context.currentTime,.03);
}
function ambience(mode, fading = .08) {
  audio?.setAmbience(mode,Number(value('ambienceVolume'))*sleepFactor,fading);
}
function sound(frequency, duration) {
  const {context,mix} = audio;
  const node = context.createOscillator(), gain = context.createGain();
  node.frequency.value = frequency;
  gain.gain.value = 0;
  const now = context.currentTime;
  gain.gain.linearRampToValueAtTime(.12,now+.04);
  if (duration) {
    gain.gain.exponentialRampToValueAtTime(.001,now+duration);
    node.stop(now+duration+.03);
  }
  node.connect(gain).connect(mix);
  node.start();
  return {node,gain};
}
function updateTone() {
  if (!audio) return;
  if (value('tone') && !audio.oscillator) audio.oscillator = sound(528);
  if (audio.oscillator) {
    const now = audio.context.currentTime;
    audio.oscillator.gain.gain.setTargetAtTime(value('tone') ? .12 * sleepFactor : 0,now,.04);
    if (!value('tone')) {
      audio.oscillator.node.stop(now+.25);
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
  rememberPosition();
  gaplessAttempt++;
  gapless?.stop();
  media.pause();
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
  $('retry').onclick = () => select(index,{converted,audioStream,position});
  $('external').hidden = !item.youtube;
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
    if (!converted && !item.url && state.integrations?.convert && media.error?.code === 4) { select(index,{manual:false,converted:true,position,autoplay}); return; }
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
  await awakeAudio();
  if (revision !== generation) return;
  updateAudio();
  const attempt = ++gaplessAttempt;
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
  seek(0);
  if (current?.youtube) $('embed').removeAttribute('src');
  rememberPosition();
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
  $('artwork').hidden = !cover || Boolean(media.videoWidth) || Boolean(current?.youtube);
  if (cover) $('artwork').src = cover;
  $('stage').classList.toggle('is-playing-video',Boolean(media.videoWidth || current?.youtube));
  $('placeholder').hidden = Boolean(current?.youtube || media.videoWidth || cover);
  $('stageTitle').textContent = current ? itemName(current.id) : tr('再生するメディアを選択','Ready to play');
  $('stageHint').hidden = Boolean(current);
  const metadata = state.metadata[current?.id];
  $('trackMeta').textContent = [metadata?.artist,metadata?.album].filter(Boolean).join(' · ');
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
  $('chapters').replaceChildren(option('—',''),...(chapterCues.length ? chapterCues.map(cue => option(cue.text,cue.startTime)) : (info?.chapters || []).map(cue => option(cue.name,cue.time))));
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
  $('caption').textContent = cues().filter(cue => cue.startTime <= time && cue.endTime > time).map(cue => cue.text).join('\n');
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
  $('play').disabled = Boolean(current?.youtube);
  $('play').textContent = playbackPaused() ? '▶' : '⏸';
  $('position').value = clock(playbackTime());
  $('duration').value = clock(playbackLength());
  $('seek').max = Number.isFinite(playbackLength()) ? playbackLength() : 1;
  $('seek').value = playbackTime();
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
  write('ambience','off');
  write('tone',false);
  ambience('off',.4);
  updateTone();
  sleepFactor = 1;
  updateAudio();
}
function endSession() {
  const ending = session;
  if (!ending) return;
  session = null;
  $('breath').hidden = true;
  $('sessionStatus').value = '';
  const ring = value('bell');
  if (ring) sound(value('bellTone') ? 528 : 660,1.6);
  if (ending.sound === 'rain' || ending.sound === 'wind') {
    setTimeout(() => { if (!session) ambience(value('ambience'),.5); },ring ? 1650 : 0);
  }
  if (!timer) api.awake(false);
}
function pollTimers() {
  const now = Date.now();
  if (timer) {
    const remaining = Math.max(0,(timer.end-now)/1000);
    $('sleepStatus').value = timer.waiting ? tr('曲の終了待ち','Waiting for track to finish') : clock(remaining);
    if (remaining === 0 && value('finishTrack') && !playbackPaused() && !current?.youtube) { timer.waiting = true; gapless?.schedule(); }
    else if (remaining === 0) {
      finishSleep();
      if (!session) api.awake(false);
    } else if (!value('finishTrack')) {
      sleepFactor = Math.min(1,remaining/8);
      updateAudio();
      ambience(session?.sound === 'rain' || session?.sound === 'wind' ? session.sound : value('ambience'));
      updateTone();
    }
  }
  $('stage').classList.toggle('is-breathing',Boolean(session && value('breathing') && state.mode === 'meditation'));
  if (session) {
    if (now >= session.end) return endSession();
    if (session.interval && now >= session.next) {
      session.next += (Math.floor((now-session.next)/session.interval)+1)*session.interval;
      sound(value('bellTone') ? 528 : 660,1.2);
    }
    $('sessionStatus').value = clock((session.end-now)/1000);
    $('breath').hidden = !value('breathing') || state.mode !== 'meditation';
    $('breath').textContent = (now-session.start)%8000 < 4000 ? tr('吸う','Breathe in') : tr('吐く','Breathe out');
  }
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
  const networks = await api.interfaces();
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
  const actions = {
    open,openFolder:async () => {
      const entries = await api.openFolder();
      if (!entries.length) return;
      enqueue(entries,false);
    },url:openUrl,play:toggle,stop,previous:() => jump(-1),next:() => jump(1),retry:() => select(state.index),
    convertDesktop:() => select(state.index,{converted:true,position:playbackTime()}),
    external:() => api.youtube(current.youtube),browser:() => api.browser(),sharing,
    fullscreen:() => document.fullscreenElement ? document.exitFullscreen() : $('stage').requestFullscreen(),
    details:() => { if (mini) { mini = false; api.mini(false); } else details = !details; renderMode(); },
    mini:() => { mini = !mini; api.mini(mini); renderMode(); },
    darken:() => { $('dimOverlay').hidden = false; $('dimOverlay').focus(); },
    dimOverlay:() => { $('dimOverlay').hidden = true; },
    clearQueue:() => { state.queue = []; state.index = -1; if (gapless?.active) gapless.active.index = -1; gapless?.schedule(); renderLists(); save(); },
    pointA:() => { segment = [playbackTime()]; status('A · '+clock(segment[0])); },
    pointB:() => { if (segment.length && playbackTime() > segment[0]) { segment[1] = playbackTime(); gapless?.schedule(); status('A–B · '+clock(segment[0])+' / '+clock(segment[1])); } },
    clearAB:() => { segment = []; status(''); },
    replay,subtitleText:() => exportCues(false),subtitleLrc:() => exportCues(true),
    settings:openSettings,
    listSave:async () => {
      if (!state.queue.length) return;
      const name = await named(tr('プレイリストを保存','Save playlist'),tr('名前','Name'));
      if (name) { state.lists.push({name,ids:[...state.queue]}); renderLists(); save(); }
    },
    presetSave:async () => {
      const name = await named(tr('再生設定プリセット','Playback preset'),tr('名前','Name'));
      if (name) {
        state.presets[name] = Object.fromEntries(fields.map(id => [id,value(id)]));
        renderLists(); save();
      }
    },
    metadata:async () => {
      if (!current) return;
      const id = current.id, previous = state.metadata[id] || {};
      const artist = textInput('text',previous.artist), album = textInput('text',previous.album);
      if (await modal(tr('メディア情報','Media details'),labelled(tr('アーティスト','Artist'),artist),labelled(tr('アルバム','Album'),album))) {
        state.metadata[id] = {...previous,artist:artist.value,album:album.value};
        save(); renderLists();
      }
    },
    sleepStart:() => {
      if (timer) { timer = null; $('sleepStatus').value = ''; sleepFactor = 1; updateAudio(); updateTone(); if (!session) api.awake(false); return; }
      timer = {end:Date.now()+limit(value('sleepMinutes'),.1,720)*60000};
      api.awake(true); pollTimers();
    },
    sessionStart:async () => {
      if (session) return endSession();
      if (!await awakeAudio()) return;
      const start = Date.now(), interval = limit(value('bellMinutes'),0,720)*60000;
      const soundscape = value('sessionSound');
      session = {start,interval,next:start+interval,end:start+limit(value('sessionMinutes'),.1,720)*60000,sound:soundscape};
      if (soundscape === 'music') play(); else pausePlayback();
      ambience(['rain','wind'].includes(soundscape) ? soundscape : 'off');
      if (value('bell')) sound(value('bellTone') ? 528 : 660,1.4);
      api.awake(true); pollTimers();
    }
  };
  for (const [id,action] of Object.entries(actions)) $(id).onclick = () => Promise.resolve().then(action).catch(error => status(error.message));
  $('modes').onclick = event => {
    if (!event.target.dataset.mode) return;
    state.mode = event.target.dataset.mode;
    details = false; renderMode(); refreshArt(); save();
  };
  $('tabs').onclick = event => { if (event.target.dataset.tab) { state.tab = event.target.dataset.tab; renderMode(); save(); } };
  for (const id of fields) $(id).addEventListener('input',async () => {
    if (id === 'gaplessToggle' && gapless?.active && !value(id)) { pausePlayback(); play(); }
    if (id === 'repeat') gapless?.schedule();
    if (id === 'fineSpeed') {
      if (!$('fineSpeed').validity.valid || !$('fineSpeed').value) return;
      setSpeed(value(id));
    }
    if (['ambience','ambienceVolume','tone'].includes(id) && await awakeAudio()) {
      ambience(value('ambience')); updateTone();
    }
    updateAudio(); showCaption(); save();
  });
  $('speed').onchange = () => { setSpeed(value('speed')); save(); };
  $('seek').oninput = () => seek(value('seek'));
  $('group').onchange = renderLists;
  $('presets').onchange = async () => {
    const preset = state.presets[value('presets')];
    if (!preset) return;
    for (const [id,val] of Object.entries(preset)) if ($(id)) write(id,val);
    setSpeed(value('fineSpeed'));
    if (await awakeAudio()) { updateAudio(); ambience(value('ambience')); updateTone(); }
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
    $('subtitleTrack').value = 'e' + (tracks.length-1);
    updateTextTrack();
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
      const entries = await api.drop(event.dataTransfer.files);
      if (entries.length) enqueue(entries,entries.length === 1);
      else status(tr('対応するメディアファイルがありません。','No supported media files.'));
    } catch (error) { status(error.message); }
  });
  document.addEventListener('keydown',event => {
    if ($('modal').open || /INPUT|BUTTON|SELECT|TEXTAREA/.test(event.target.tagName)) return;
    if (event.code === 'Space') { event.preventDefault(); toggle(); }
    if (event.code === 'KeyR') replay();
    if (event.code === 'Escape') $('dimOverlay').hidden = true;
  });
  media.addEventListener('ended',() => { rememberPosition(); save(); jump(1,true); });
  for (const type of ['timeupdate','play','pause','durationchange','ended']) media.addEventListener(type,updateTime);
  media.addEventListener('pause',() => { rememberPosition(); save(); });
  setInterval(() => { updateTime(); pollTimers(); },250);
  api.onControl(({action,value:argument}) => {
    if (action === 'volume') { write('volume',limit(argument,0,1)); updateAudio(); save(); }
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
  if (state.draft?.entries) {
    draft = state.draft.entries;
    draftToken = state.draft.token || crypto.randomUUID();
    draftLimit = state.draft.limit || 0;
    draftSource = state.draft.source === 'youtube' ? 'youtube' : 'local';
    $('playlistSource').value = draftSource;
  }
  for (const [id,tracks] of Object.entries(state.subtitles || {})) subtitleSets.set(id,tracks);
  for (const item of [...config.files,...Object.values(state.external || {})]) items.set(item.id,item);
  for (const [id,val] of Object.entries(state.controls || {})) if ($(id)) write(id,val);
  setSpeed(value('fineSpeed'));
  wire();
  language();
  if (state.index >= 0 && state.queue[state.index]) select(state.index,{autoplay:false,manual:false});
})().catch(error => status(error.message));
