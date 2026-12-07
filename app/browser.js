'use strict';
const $ = id => document.getElementById(id);
const media = $('media');
const sameComputer = location.hostname === '127.0.0.1';
const translatePage = OnigiriLocale.bind(document);
let language = OnigiriLocale.detect(navigator.languages?.length ? navigator.languages : navigator.language);
let queue = [], index = -1, revision = 0, fade, polling = false, hostState, accessRevision;
let effects, graphPromise, conversion = false, prepare, remoteMode = false, paired = false;
let preference = {};
let lastSave = 0;
let videoControls;
const soundFields = ['speed','repeatLocal','browserTuning','browserAmbience','browserAmbienceVolume'];
function speedOption(select,rate) {
  const speed = Math.min(3,Math.max(.25,Number(rate) || 1));
  let option = Array.from(select.options).find(option => Number(option.value) === speed);
  if (!option) {
    option = document.createElement('option');
    option.value = String(speed); option.textContent = speed+'×';
    select.append(option);
  }
  select.value = option.value;
  return speed;
}
function applyPlaybackSpeed() {
  const speed = speedOption($('speed'),$('speed').value);
  media.defaultPlaybackRate = speed;
  media.playbackRate = speed;
}
try { preference = JSON.parse(localStorage.getItem('onigiri.browser.player') || '{}') || {}; } catch {}
if (Number(preference.browserTuning) === 21.31) preference.browserTuning = 15.641287;
for (const field of soundFields) if (preference[field] !== undefined) $(field).value = preference[field];
speedOption($('speed'),preference.speed ?? 1);
applyPlaybackSpeed();
let localShuffle = Boolean(preference.shuffleLocal);
$('shuffleLocal').setAttribute('aria-pressed',String(localShuffle));
if (Number.isFinite(preference.volume)) media.volume = Math.min(1,Math.max(0,preference.volume));
if (OnigiriLocale.supported(preference.language)) language = preference.language;
function savePreferences(position = false) {
  for (const field of soundFields) preference[field] = $(field).value;
  preference.shuffleLocal = localShuffle;
  preference.language = language;
  preference.volume = media.volume;
  const item = queue[index];
  if (position && item && !item.youtube && media.readyState >= 1) {
    preference.positions ||= {};
    delete preference.positions[item.id];
    preference.positions[item.id] = media.ended ? 0 : media.currentTime;
    const keys = Object.keys(preference.positions);
    if (keys.length > 100) delete preference.positions[keys[0]];
  }
  try { localStorage.setItem('onigiri.browser.player',JSON.stringify(preference)); } catch {}
}
const tr = (ja,en) => OnigiriLocale.translate(language,en,ja);
preference.sound = OnigiriSound.migrate(preference.sound,preference.browserBass,preference.browserMid,preference.browserTreble);
const soundPanel = mountSoundControls($('browserSound'),preference.sound,{
  translate:tr,
  onChange:profile => { preference.sound = profile; savePreferences(); enableEffects().then(applyEffects); }
});
let hostSoundLock = 0, hostSoundSnapshot = '';
const hostSoundPanel = mountSoundControls($('hostSound'),OnigiriSound.settings(),{
  translate:tr,
  onChange:profile => {
    hostSoundLock = Date.now() + 900;
    hostSoundSnapshot = JSON.stringify(profile);
    control('sound',0,{sound:profile});
  }
});
let lastMessage = ['', ''];
const status = (ja = '',en = '') => {
  lastMessage = [ja,en];
  $('message').textContent = tr(ja,en);
};
const time = seconds => Math.floor((seconds || 0)/60)+':'+String(Math.floor((seconds || 0)%60)).padStart(2,'0');
function connected(flag) {
  $('connection').textContent = flag ? tr('接続済み','Connected') : tr('未接続','Disconnected');
  $('connection').classList.toggle('connected',flag);
}
function renderLanguage() {
  translatePage(language);
  $('language').value = language;
  if ($('local').classList.contains('audio-only') && queue[index]) $('emptyTitle').textContent = queue[index].name;
  connected(paired);
  soundPanel.relabel();
  hostSoundPanel.relabel();
  videoControls?.relabel();
  status(...lastMessage);
}
videoControls = mountBrowserVideoControls({stage:$('browserStage'),media,translate:tr,formatTime:time,
  getSpeed:() => $('speed').value,
  setSpeed:rate => {speedOption($('speed'),rate);applyPlaybackSpeed();savePreferences();updateMediaSession();},
  togglePlay:() => $('togglePlay').click(),isVisible:() => !remoteMode && !queue[index]?.youtube});
OnigiriLocale.languageOptions($('language'));
$('language').onchange = () => { language = $('language').value; renderLanguage(); savePreferences(); };
async function request(endpoint, parameters, method, signal, body) {
  try {
    return await fetch(endpoint+(parameters ? '?'+new URLSearchParams(parameters) : ''),{
      method,cache:'no-store',signal,
      ...(body && {headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
    });
  }
  catch (error) {
    if (error.name !== 'AbortError') status('接続が切れました。','Connection lost.');
    return null;
  }
}
function updateMediaSession() {
  if (!('mediaSession' in navigator)) return;
  const item = queue[index];
  const hasMedia = !remoteMode && item && !item.youtube && Boolean(media.getAttribute('src'));
  if (!hasMedia) {
    navigator.mediaSession.playbackState = 'none';
    return;
  }
  if (typeof MediaMetadata === 'function') {
    navigator.mediaSession.metadata = new MediaMetadata({title:item.name,artist:'Onigiri Player'});
  }
  navigator.mediaSession.playbackState = media.paused || media.ended ? 'paused' : 'playing';
  if (typeof navigator.mediaSession.setPositionState === 'function' && Number.isFinite(media.duration) && media.duration > 0) {
    try {
      navigator.mediaSession.setPositionState({duration:media.duration,playbackRate:media.playbackRate || 1,position:Math.min(media.currentTime,media.duration)});
    } catch {}
  }
}
function syncTransport() {
  const youtube = Boolean(queue[index]?.youtube);
  const hasMedia = Boolean(media.getAttribute('src'));
  $('togglePlay').textContent = hasMedia && !media.paused && !media.ended ? '⏸' : '▶';
  $('togglePlay').disabled = youtube || !queue.length;
  $('stopLocal').disabled = youtube || !hasMedia;
  updateMediaSession();
  videoControls?.update();
}
function clearMedia() {
  applyPlaybackSpeed();
  media.pause();
  effects?.clearReverb();
  media.removeAttribute('src');
  media.querySelectorAll('track').forEach(track => track.remove());
  media.load();
  media.hidden = true;
  $('browserEmbed').hidden = true;
  $('browserEmbed').removeAttribute('src');
  $('externalLink').hidden = true;
  $('empty').hidden = false;
  $('emptyTitle').textContent = tr('再生する項目を選んでください','Choose an item to play');
  $('local').classList.remove('audio-only');
  syncTransport();
  videoControls?.update();
}
function disconnect(pairAgain = false) {
  accessRevision = undefined;
  if (pairAgain) {
    savePreferences(true);
    queue = []; index = -1;
    $('library').replaceChildren();
  }
  paired = false;
  hostState = undefined;
  connected(false);
  if (pairAgain) {
    $('pair').hidden = sameComputer;
    $('content').hidden = true;
    if (sameComputer) status('デスクトップアプリの「LAN」から「ブラウザで開く」を選んで接続してください。','Choose LAN → Open in browser in the desktop app to connect.');
  }
  revision++;
  prepare?.abort();
  clearMedia();
  effects?.setAmbience('off',0);
  index = -1;
}
function applyEffects() {
  if (!effects) return;
  effects.setPitch(Number($('browserTuning').value),false);
  effects.setSound(preference.sound);
  effects.setAmbience(remoteMode ? 'off' : $('browserAmbience').value,Number($('browserAmbienceVolume').value));
}
async function enableEffects() {
  if (!graphPromise) {
    graphPromise = createAudioEffects(media,{allowLegacy:true}).then(engine => {
      effects = engine;
      applyEffects();
      return engine;
    }).catch(() => {
      graphPromise = undefined;
      status('このブラウザでは音質調整を使用できません。','Sound processing is unavailable in this browser.');
      return null;
    });
  }
  const engine = await graphPromise;
  await engine?.context.resume();
}
async function fadeTrack() {
  if (fade) return fade;
  // Hidden tabs can stop delivering animation frames (including lock-screen
  // track changes), so never wait for a visual fade before changing sources.
  if (media.paused || document.hidden) return;
  if (effects) {
    const now = effects.context.currentTime, gain = effects.fade.gain;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(gain.value,now);
    gain.linearRampToValueAtTime(0,now+.12);
    fade = new Promise(resolve => setTimeout(resolve,120)).finally(() => { fade = null; });
    return fade;
  }
  const volume = media.volume, start = performance.now();
  fade = new Promise(resolve => {
    const step = now => {
      const portion = Math.min(1,(now-start)/120);
      media.volume = volume*(1-portion);
      if (portion < 1) requestAnimationFrame(step);
      else { media.pause(); media.volume = volume; resolve(); }
    };
    requestAnimationFrame(step);
  }).finally(() => { fade = null; });
  return fade;
}
function attachSubtitles(id,token) {
  request('/subtitles/' + id).then(async response => {
    if (!response?.ok || token !== revision) return;
    const tracks = await response.json();
    if (token !== revision) return;
    tracks.forEach((name,i) => {
      const track = document.createElement('track');
      track.kind = 'subtitles';
      track.label = name;
      track.src = '/subtitles/' + id + '?track=' + i;
      media.append(track);
    });
  });
}
async function select(next, {manual = true,converted = false,position} = {}) {
  const item = queue[next];
  if (!item || !paired) return;
  const token = ++revision;
  prepare?.abort();
  if (manual) await fadeTrack();
  if (token !== revision) return;
  next = queue.findIndex(entry => entry.id === item.id);
  if (next < 0) return;
  const retry = options => select(queue.findIndex(entry => entry.id === item.id),options);
  savePreferences(true);
  clearMedia();
  index = next;
  position ??= manual ? (preference.positions?.[item.id] || 0) : 0;
  $('retryLocal').hidden = true;
  $('convertLocal').hidden = Boolean(!conversion || item.youtube || converted);
  $('localTitle').textContent = item.name;
  $('soundPanel').hidden = Boolean(item.youtube);
  Array.from($('library').children).forEach(li => li.firstElementChild.setAttribute('aria-current',Number(li.dataset.index) === index));
  if (item.youtube) {
    effects?.setAmbience('off',0);
    $('externalLink').href = 'https://www.youtube.com/watch?v='+item.youtube;
    $('externalLink').hidden = false;
    if (item.embeddable !== false) {
      $('empty').hidden = true;
      $('browserEmbed').hidden = false;
      $('browserEmbed').src = 'https://www.youtube-nocookie.com/embed/'+item.youtube+'?autoplay=1';
    }
    status('YouTubeプレイヤーで操作できます。','Use the controls in the YouTube player.');
    return;
  }
  applyEffects();
  if (!effects && ($('browserAmbience').value !== 'off' || Number($('browserTuning').value) !== 0 ||
      OnigiriSound.active(preference.sound))) enableEffects().then(applyEffects);
  const src = '/media/'+item.id+(converted ? '?converted=1' : '');
  if (converted) {
    prepare = new AbortController();
    status('ホストで変換を準備しています…','The host is preparing a converted copy…');
    const response = await request(src,null,'HEAD',prepare.signal);
    if (token !== revision) return;
    if (!response?.ok) {
      $('retryLocal').hidden = false;
      $('retryLocal').onclick = () => retry({converted,position});
      status(response?.status === 429 ? 'ホストの変換が混み合っています。' : '変換できませんでした。ホストのFFmpeg設定を確認してください。',
        response?.status === 429 ? 'The host is busy converting media.' : 'Conversion failed. Check FFmpeg settings on the host.');
      return;
    }
  }
  if (effects) {
    effects.fade.gain.cancelScheduledValues(effects.context.currentTime);
    effects.fade.gain.value = 1;
  }
  $('empty').hidden = true;
  media.hidden = false;
  media.onloadedmetadata = () => {
    if (token !== revision) return;
    applyPlaybackSpeed();
    const audioOnly = media.videoWidth === 0;
    $('local').classList.toggle('audio-only',audioOnly);
    $('empty').hidden = !audioOnly;
    if (audioOnly) $('emptyTitle').textContent = item.name;
    if (position > 0) media.currentTime = Math.min(position,media.duration || position);
  };
  media.onerror = () => {
    if (token !== revision) return;
    if (!converted && conversion) { retry({converted:true,position:media.currentTime}); return; }
    $('retryLocal').hidden = false;
    $('retryLocal').onclick = () => retry({converted,position});
    status('この形式を再生できませんでした。','This format could not be played.');
  };
  status('読み込み中…','Loading…');
  media.oncanplay = () => { if (token === revision) status(); };
  media.src = src;
  media.preservesPitch = true;
  applyPlaybackSpeed();
  attachSubtitles(item.id,token);
  if (effects) effects.context.resume();
  try { await media.play(); }
  catch (error) {
    if (token !== revision || error.name === 'AbortError' || error.name === 'NotSupportedError') return;
    status('プレイヤーの再生ボタンを押してください。','Press Play on the media player.');
  }
}
async function refresh() {
  const [response,capabilities] = await Promise.all([request('/library'),request('/capabilities')]);
  if (!response) return;
  if (response.status === 401) return disconnect(true);
  if (!response.ok) return;
  accessRevision = response.headers.get('X-Onigiri-Library-Revision');
  if (capabilities?.ok) conversion = (await capabilities.json()).conversion;
  paired = true;
  connected(true);
  $('pair').hidden = true;
  $('content').hidden = false;
  requestAnimationFrame(() => window.scrollTo(0,0));
  const id = queue[index]?.id;
  queue = await response.json();
  index = queue.findIndex(entry => entry.id === id);
  if (id && index < 0) {
    prepare?.abort();
    revision++;
    clearMedia();
    $('localTitle').textContent = '—';
  }
  renderLocalLibrary();
  if (!queue.length) status('ホストのLAN共有で再生する項目を選択してください。','Choose the items to share on the host.');
  else status();
  syncTransport();
}
function renderLocalLibrary() {
  const filter = $('browserFilter').value.trim().toLowerCase();
  $('library').replaceChildren(...queue.flatMap((item,i) => {
    if (filter && !item.name.toLowerCase().includes(filter)) return [];
    const li = document.createElement('li'), button = document.createElement('button');
    li.dataset.index = String(i);
    button.className = 'item-name';
    button.textContent = item.name;
    button.setAttribute('aria-current',i === index);
    button.onclick = () => select(i);
    li.append(button);
    return [li];
  }));
}
function advance(step, manual = true) {
  if (!queue.length) return;
  if (localShuffle && queue.length > 1) {
    let pick = index;
    while (pick === index) pick = Math.floor(Math.random()*queue.length);
    return select(pick,{manual});
  }
  const next = index + step;
  if (next >= 0 && next < queue.length) return select(next,{manual});
  if ($('repeatLocal').value === 'all') return select(step > 0 ? 0 : queue.length-1,{manual});
}
$('browserFilter').oninput = renderLocalLibrary;
$('shuffleLocal').onclick = () => {
  localShuffle = !localShuffle;
  $('shuffleLocal').setAttribute('aria-pressed',String(localShuffle));
  savePreferences();
};
$('repeatLocal').onchange = () => savePreferences();
$('pairForm').onsubmit = async event => {
  event.preventDefault();
  const response = await request('/pair',null,'POST',undefined,{code:$('code').value});
  if (response?.ok) { $('code').value = ''; refresh(); }
  else if (response?.status === 429) status('試行回数の上限です。1分後に再試行してください。','Too many attempts. Try again in one minute.');
  else if (response) status('ペアリングコードが一致しません。','Pairing code did not match.');
};
$('refresh').onclick = refresh;
$('previous').onclick = () => advance(-1);
$('next').onclick = () => advance(1);
$('togglePlay').onclick = async () => {
  if (queue[index]?.youtube) return;
  if (!media.getAttribute('src')) { if (queue.length) select(index >= 0 ? index : 0); return; }
  if (media.paused) {
    if (effects) await effects.context.resume();
    try { await media.play(); } catch {}
  } else media.pause();
};
$('stopLocal').onclick = () => {
  media.pause();
  if (media.readyState >= 1) media.currentTime = 0;
  savePreferences(true);
  syncTransport();
};
$('convertLocal').onclick = () => select(index,{converted:true,position:media.currentTime});
$('speed').onchange = () => { applyPlaybackSpeed(); savePreferences(); updateMediaSession(); };
media.onratechange = () => {
  // Source loading may emit a reset event before metadata is available.
  if (media.readyState < 1 || !media.getAttribute('src')) return;
  speedOption($('speed'),media.playbackRate);
  applyPlaybackSpeed();
  savePreferences();
  updateMediaSession();
};
media.onplay = syncTransport;
media.onended = () => {
  syncTransport();
  savePreferences(true);
  if ($('repeatLocal').value === 'one') select(index,{manual:false,position:0});
  else advance(1,false);
};
media.onpause = () => { syncTransport(); savePreferences(true); };
media.ontimeupdate = () => {
  const now = Date.now();
  if (now-lastSave > 2500) { lastSave = now; savePreferences(true); }
};
window.addEventListener('pagehide',() => savePreferences(true));
media.onvolumechange = () => { if (!fade) savePreferences(); };
for (const id of soundFields.filter(field => field !== 'speed' && field !== 'repeatLocal')) {
  $(id).oninput = () => { savePreferences(); enableEffects().then(applyEffects); };
}
let hostLibrarySnapshot = '';
function renderHostLibrary() {
  const queueItems = hostState?.queue || [];
  const lists = hostState?.lists || [];
  const show = Boolean(hostState?.control && (queueItems.length || lists.length));
  $('hostLibrary').hidden = !show;
  if (!show) { hostLibrarySnapshot = ''; return; }
  const snapshot = JSON.stringify({index:hostState.index,queue:queueItems,lists});
  if (snapshot === hostLibrarySnapshot) return;
  hostLibrarySnapshot = snapshot;
  $('hostQueue').replaceChildren(...queueItems.map(item => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = item.name;
    if (item.index === hostState.index) btn.setAttribute('aria-current','true');
    btn.onclick = () => control('selectTrack',item.index);
    li.append(btn);
    return li;
  }));
  $('hostListsSection').hidden = !lists.length;
  $('hostLists').replaceChildren(...lists.map(list => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    const count = document.createElement('small');
    count.textContent = String(list.count);
    btn.append(list.name,count);
    btn.onclick = () => control('selectList',list.index);
    li.append(btn);
    return li;
  }));
}
async function poll() {
  if (polling || $('content').hidden) return;
  polling = true;
  try {
    const response = await request('/state');
    if (!response) { if (paired) disconnect(); return; }
    if (response.status === 401) return disconnect(true);
    if (!response.ok) return;
    if (!paired) { await refresh(); return; }
    const nextAccessRevision = response.headers.get('X-Onigiri-Library-Revision');
    if (accessRevision !== undefined && nextAccessRevision !== accessRevision) await refresh();
    accessRevision = nextAccessRevision;
    hostState = await response.json();
    if (!remoteMode) return;
    $('title').textContent = hostState.title || '—';
    $('hostTime').value = time(hostState.time);
    $('hostDuration').value = time(hostState.duration);
    $('host').querySelector('[data-action=toggle]').textContent = hostState.playing ? '⏸' : '▶';
    $('seek').max = hostState.duration || 1;
    if (document.activeElement !== $('seek')) $('seek').value = hostState.time || 0;
    if (document.activeElement !== $('volume')) $('volume').value = hostState.volume || 0;
    if (document.activeElement !== $('hostSpeed')) speedOption($('hostSpeed'),hostState.speed ?? 1);
    $('hostSubtitle').setAttribute('aria-pressed',String(Boolean(hostState.subtitle?.enabled)));
    $('hostSubtitle').disabled = !hostState.control || hostState.external || !hostState.subtitle?.available;
    for (const el of $('host').querySelectorAll('input,button,select')) {
      el.disabled = el.closest('#hostLibrary,#hostSleepPanel') ? !hostState.control : !hostState.control || hostState.external;
    }
    if (hostState.sleep) {
      if (document.activeElement !== $('hostFinishTrack')) $('hostFinishTrack').checked = Boolean(hostState.sleep.finishTrack);
      $('hostSleepCancel').disabled = !hostState.control || !hostState.sleep.active;
      $('hostSleepStatus').value = !hostState.sleep.active ? '' :
        hostState.sleep.waiting ? tr('曲の終了後に停止','Stops after track') : time(hostState.sleep.remaining);
    }
    const meditationPanel = $('hostMeditationPanel');
    if (hostState.meditation) {
      $('hostMeditationStatus').value = !hostState.meditation.active ? '' :
        (hostState.meditation.paused ? tr('一時停止中','Paused') : tr(hostState.meditation.phase === 'inhale' ? '吸う' : hostState.meditation.phase === 'exhale' ? '吐く' : '静坐','Meditation')) +
        ' · ' + time(hostState.meditation.remaining);
      meditationPanel.querySelectorAll('[data-meditation]').forEach(button => { button.disabled = !hostState.control; });
    }
    if (hostState.control && Date.now() > hostSoundLock && !$('hostSoundPanel').contains(document.activeElement)) {
      $('hostTuning').value = String(hostState.tuning ?? 0);
      $('hostAmbience').value = hostState.ambience || 'off';
      if (hostState.ambience && hostState.ambience !== 'off') $('hostAmbienceVolume').value = hostState.ambienceVolume ?? .25;
      const nextSound = JSON.stringify(hostState.sound || {});
      if (hostState.sound && nextSound !== hostSoundSnapshot) {
        hostSoundSnapshot = nextSound;
        hostSoundPanel.replace(hostState.sound);
      }
    }
    renderHostLibrary();
    if (!hostState.control) status('ホスト操作をデスクトップ側で許可してください。','Allow host control on the desktop.');
    else if (hostState.external) status('YouTubeプレイヤーで操作してください。','Use the YouTube player to control playback.');
    else status();
  } finally { polling = false; }
}
function changeMode(host) {
  remoteMode = host;
  $('local').hidden = host;
  $('host').hidden = !host;
  $('remote').setAttribute('aria-current',String(host));
  $('independent').setAttribute('aria-current',String(!host));
  if (host) {
    media.pause();
    $('browserEmbed').removeAttribute('src');
    $('browserEmbed').hidden = true;
    applyEffects();
    updateMediaSession();
    poll();
  } else {
    if (queue[index]?.youtube) select(index,{manual:false});
    applyEffects();
    updateMediaSession();
    status();
  }
}
$('remote').onclick = () => changeMode(true);
$('independent').onclick = () => changeMode(false);
function control(action,value = 0,body) {
  const allowExternal = action === 'selectTrack' || action === 'selectList' || action === 'sleep';
  if (hostState?.control && (allowExternal || !hostState.external)) request('/control',body ? {action} : {action,value},'POST',undefined,body);
}
document.querySelectorAll('[data-action]').forEach(el => { el.onclick = () => control(el.dataset.action); });
document.querySelectorAll('[data-meditation]').forEach(el => {
  el.onclick = () => control('meditation',0,{command:el.dataset.meditation});
});
document.querySelectorAll('[data-sleep]').forEach(el => {
  el.onclick = () => control('sleep',0,{minutes:Number(el.dataset.sleep),finishTrack:$('hostFinishTrack').checked});
});
$('seek').onchange = () => control('seek',$('seek').value);
$('volume').onchange = () => control('volume',$('volume').value);
$('hostSpeed').onchange = () => control('speed',$('hostSpeed').value);
$('hostSubtitle').onclick = () => control('subtitle',0,{enabled:$('hostSubtitle').getAttribute('aria-pressed') !== 'true'});
$('hostTuning').onchange = () => { hostSoundLock = Date.now() + 900; control('tuning',$('hostTuning').value); };
const sendHostAmbience = () => {
  hostSoundLock = Date.now() + 900;
  const mode = $('hostAmbience').value;
  if (mode !== 'off' && Number($('hostAmbienceVolume').value) === 0) $('hostAmbienceVolume').value = .25;
  control('ambience',0,{mode,volume:Number($('hostAmbienceVolume').value)});
};
$('hostAmbience').onchange = sendHostAmbience;
$('hostAmbienceVolume').oninput = sendHostAmbience;
if ('mediaSession' in navigator) {
  const actions = {
    play:() => { if (!remoteMode && media.paused) $('togglePlay').click(); },
    pause:() => { if (!remoteMode && !media.paused) media.pause(); },
    previoustrack:() => { if (!remoteMode) select(index-1); },
    nexttrack:() => { if (!remoteMode) select(index+1); },
    seekto:details => { if (!remoteMode && media.readyState >= 1 && Number.isFinite(details?.seekTime)) { media.currentTime = details.seekTime; updateMediaSession(); } }
  };
  for (const [name,handler] of Object.entries(actions)) {
    try { navigator.mediaSession.setActionHandler(name,handler); } catch {}
  }
}
renderLanguage();
async function connect() {
  if (sameComputer && location.hash.startsWith('#connect=')) {
    const token = new URLSearchParams(location.hash.slice(1)).get('connect');
    history.replaceState(null,'',location.pathname+location.search);
    await request('/connect',null,'POST',undefined,{token});
  }
  await refresh();
}
connect();
setInterval(poll,1500);
