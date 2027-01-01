'use strict';
const $ = id => document.getElementById(id);
const media = $('media');
const sameComputer = location.hostname === '127.0.0.1';
const translatePage = OnigiriLocale.bind(document);
let language = OnigiriLocale.detect(navigator.languages?.length ? navigator.languages : navigator.language);
let queue = [], index = -1, revision = 0, fade, polling = false, hostState, accessRevision;
let effects, graphPromise, conversion = false, prepare, remoteMode = false, paired = false, activeTab = 'local';
let lanModes = {video:true,music:true,relax:true,meditation:true,workout:true};
let browserSortDir = 'asc';
let localSegment = [], browserBrainwave = null, browserRamping = null;
const brAmbienceLevels = {music:.75,rain:0,fire:0,wind:0,ocean:0,brown:0,pink:0,forest:0,stream:0,fan:0,white:0,tone:0};
const brMixerMutes = {};
let brSleepTimer = null, brMedSession = null, brWorkoutSession = null;
let brVisualizerEnabled = true, brVisualizerStyle = 'spectrum', brVisualizerFrame = 0, brVisualizerRenderer = null;
let brBwMode = 'pure', brMusicBwActive = false;
let preference = {};
let lastSave = 0;
let videoControls;
const soundFields = ['speed','repeatLocal','browserTuning','browserTuningMode','browserTuningHz','browserTuningSourceHz','browserTuningSemitones','browserAmbience','browserAmbienceVolume'];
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
const tr = (ja,en) => OnigiriLocale.translate(language,en,ja);
let localShuffle = Boolean(preference.shuffleLocal);
function syncShuffleLocalBtn() {
  const btn = $('shuffleLocal');
  if (!btn) return;
  const text = tr('シャッフル','Shuffle')+' · '+(localShuffle ? tr('オン','On') : tr('オフ','Off'));
  btn.setAttribute('aria-pressed',String(localShuffle));
  btn.setAttribute('aria-label',text);
  btn.title = text;
}
syncShuffleLocalBtn();
if (Number.isFinite(preference.volume)) media.volume = Math.min(1,Math.max(0,preference.volume));
brAmbienceLevels.music = media.volume;
if ($('localVolume')) $('localVolume').value = String(media.volume);
if (OnigiriLocale.supported(preference.language)) language = preference.language;
function savePreferences(position = false) {
  for (const field of soundFields) preference[field] = $(field).value;
  preference.shuffleLocal = localShuffle;
  preference.language = language;
  preference.volume = media.volume;
  if ($('brWorkoutPreset')) preference.workoutPreset = $('brWorkoutPreset').value;
  if ($('brWorkoutVoiceLevel')) preference.workoutVoiceLevel = $('brWorkoutVoiceLevel').value;
  if ($('brWorkoutVoice')) preference.workoutVoice = $('brWorkoutVoice').checked;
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
preference.sound = OnigiriSound.migrate(preference.sound,preference.browserBass,preference.browserMid,preference.browserTreble);
let brAbLastLufs = null;
const soundPanel = mountSoundControls($('browserSound'),preference.sound,{
  translate:tr,
  gearProfiles:preference.gearSoundProfiles || {},
  onSaveGearProfile: (name, prof, all) => {
    preference.gearSoundProfiles = {...all};
    savePreferences();
    status('機器プロファイルを保存しました: ' + name, 'Saved gear profile: ' + name);
  },
  onDeleteGearProfile: (name, all) => {
    preference.gearSoundProfiles = {...all};
    savePreferences();
    status('機器プロファイルを削除しました: ' + name, 'Deleted gear profile: ' + name);
  },
  onChange:profile => { preference.sound = profile; savePreferences(); enableEffects().then(applyEffects); },
  onLoadIR: async file => {
    try {
      await enableEffects();
      if (!effects) return;
      const buf = await effects.context.decodeAudioData(await file.arrayBuffer());
      effects.setCustomIR(buf);
      preference.sound = OnigiriSound.settings({...preference.sound, irEnabled:true, irName:file.name});
      soundPanel.replace(preference.sound);
      savePreferences(); applyEffects();
      status('IRを読み込みました: ' + file.name, 'Loaded IR: ' + file.name);
    } catch (err) {
      status('IRの読み込みに失敗しました', 'Failed to load IR');
    }
  },
  onClearIR: () => { effects?.setCustomIR?.(null); },
  onApplyA4: (hz) => {
    if (!Number.isFinite(hz) || hz < 400 || hz > 466) return;
    const rounded = Number(hz.toFixed(1));
    preference.browserTuning = 'custom';
    preference.browserTuningHz = rounded;
    if ($('browserTuning')) $('browserTuning').value = 'custom';
    if ($('browserTuningHz')) $('browserTuningHz').value = String(rounded);
    savePreferences(); enableEffects().then(applyEffects);
    status('検出された A4 に調律を適用しました: ' + rounded + ' Hz', 'Applied detected A4: ' + rounded + ' Hz');
  },
  onABToggle: (isBypass, profile) => {
    if (!effects) return;
    if (!profile.gainMatchAB) { effects.setGainMatchOffset?.(0); return; }
    const meters = effects.getMeters();
    if (isBypass) {
      brAbLastLufs = meters.lufsM > -65 ? meters.lufsM : null;
      setTimeout(() => {
        if (!effects || !soundPanel.isABBypass()) return;
        const after = effects.getMeters();
        if (brAbLastLufs !== null && after.lufsM > -65) {
          effects.setGainMatchOffset?.(Math.max(-12, Math.min(12, brAbLastLufs - after.lufsM)));
        }
      }, 120);
    } else {
      effects.setGainMatchOffset?.(0);
    }
  }
});
let hostSoundLock = 0, hostSoundSnapshot = '', hostSoundThrottle = 0, hostSoundPending = null;
const hostSoundPanel = mountSoundControls($('hostSound'),OnigiriSound.settings(),{
  translate:tr,
  isRemote:true,
  onSaveGearProfile: (name, prof) => { control('gearProfile', 0, {op:'save', name, sound:prof.sound}); },
  onDeleteGearProfile: (name) => { control('gearProfile', 0, {op:'delete', name}); },
  onApplyA4: (hz) => {
    if (!Number.isFinite(hz) || hz < 400 || hz > 466) return;
    control('tuning', 0, {preset:'custom', hz:Number(hz.toFixed(1))});
  },
  onChange:profile => {
    hostSoundLock = Date.now() + 1200;
    hostSoundSnapshot = JSON.stringify(profile);
    hostSoundPending = profile;
    if (!hostSoundThrottle) {
      hostSoundThrottle = setTimeout(() => {
        hostSoundThrottle = 0;
        if (hostSoundPending) {
          const next = hostSoundPending;
          hostSoundPending = null;
          control('sound',0,{sound:next});
        }
      },80);
    }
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
  renderBrowserVisualizerStyles();
  renderBrowserRelaxScenes();
  renderBrowserMixer();
  renderBrowserRampingGraph();
  renderBrowserWorkoutPlan();
  brMovementGuide()?.relabel?.();
  updateBrowserRampingUI();
  if (brMedSession && $('brMedPause')) $('brMedPause').textContent = brMedSession.paused ? tr('再開','Resume') : tr('一時停止','Pause');
  if (brWorkoutSession && $('brWorkoutPause')) $('brWorkoutPause').textContent = brWorkoutSession.paused ? tr('再開','Resume') : tr('一時停止','Pause');
  if ($('repeatLocalBtn')) syncRepeatLocalBtn();
  syncShuffleLocalBtn();
  if (remoteMode && hostState) renderHostState();
  else status(...lastMessage);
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
  const hasVideo = Boolean(!youtube && media.videoWidth > 0);
  $('togglePlay').textContent = hasMedia && !media.paused && !media.ended ? '⏸' : '▶';
  $('togglePlay').disabled = youtube || !queue.length;
  $('stopLocal').disabled = youtube || !hasMedia;
  if ($('brStageVideo')) $('brStageVideo').hidden = !hasVideo;
  if ($('brStageShot')) $('brStageShot').hidden = !hasVideo;
  if ($('brMusicPlay')) $('brMusicPlay').textContent = hasMedia && !media.paused && !media.ended ? '⏸' : '▶';
  if ($('brMusicTitle')) $('brMusicTitle').textContent = queue[index]?.name || tr('再生するメディアを選択','Ready to play');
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
  if (typeof stopMirroring === 'function') stopMirroring();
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
function effectiveBrowserTuningCents() {
  const mode = $('browserTuning').value;
  const semi = Math.max(-12, Math.min(12, Number($('browserTuningSemitones')?.value) || 0));
  if (mode === 'custom') {
    const targetHz = Math.max(400, Math.min(466, Number($('browserTuningHz')?.value) || 440));
    const sourceHz = Math.max(400, Math.min(466, Number($('browserTuningSourceHz')?.value) || 440));
    return 1200 * Math.log2(targetHz / sourceHz) + semi * 100;
  }
  const sourceHz = Math.max(400, Math.min(466, Number($('browserTuningSourceHz')?.value) || 440));
  const sourceComp = Math.abs(sourceHz - 440) > 0.05 ? 1200 * Math.log2(440 / sourceHz) : 0;
  return (Number(mode) || 0) + sourceComp + semi * 100;
}
function applyEffects() {
  const cents = effectiveBrowserTuningCents();
  const varispeed = $('browserTuningMode')?.value === 'varispeed' && Math.abs(cents) > 0.001;
  const baseSpeed = Number($('speed')?.value) || 1;
  const factor = varispeed ? Math.pow(2, cents / 1200) : 1;
  if ('preservesPitch' in media) media.preservesPitch = !varispeed;
  else if ('webkitPreservesPitch' in media) media.webkitPreservesPitch = !varispeed;
  const nextRate = Math.max(0.25, Math.min(3, baseSpeed * factor));
  if (Math.abs(media.playbackRate - nextRate) > 0.0002) media.playbackRate = nextRate;
  if (!effects) return;
  effects.setMainVolume?.(media.volume);
  effects.setPitch(varispeed ? 0 : cents, false);
  effects.setSound(soundPanel.isABBypass() ? OnigiriSound.settings({...preference.sound, pureDirect:true}) : preference.sound);
  syncBrowserAmbience();
}
async function enableEffects() {
  if (!graphPromise) {
    const up = preference.sound?.upsampleFactor === '4x' ? 4 : preference.sound?.upsampleFactor === '2x' ? 2 : 1;
    const sampleRate = up > 1 ? Math.min(192000, 48000 * up) : undefined;
    graphPromise = createAudioEffects(media,{allowLegacy:true, sampleRate}).then(engine => {
      effects = engine;
      if (window.OnigiriBrainwave && !browserBrainwave) {
        browserBrainwave = new OnigiriBrainwave.BrainwaveEngine(engine.context,engine.brainwaveBus);
      }
      if (window.OnigiriRamping && !browserRamping) {
        browserRamping = new OnigiriRamping.RampingScheduler({
          engine:browserBrainwave,
          onTick:() => updateBrowserRampingUI(),
          onStateChange:() => updateBrowserRampingUI(),
          onComplete:() => { if ($('brRampingBell')?.checked) playBrowserBell(528); updateBrowserRampingUI(); }
        });
        browserRamping.setPreset($('brRampingPreset')?.value || 'deepMeditation');
        renderBrowserRampingGraph();
      }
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
async function select(next, {manual = true,converted = false,position,autoplay = true} = {}) {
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
  if ($('brMusicQuickList')) Array.from($('brMusicQuickList').children).forEach((li,i) => li.firstElementChild?.setAttribute('aria-current',String(i === index)));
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
      OnigiriSound.active(preference.sound) || (activeTab === 'music' && brVisualizerEnabled))) enableEffects().then(applyEffects);
  const src = item.localUrl || ('/media/'+item.id+(converted ? '?converted=1' : ''));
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
  if (!autoplay) return;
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
  if (capabilities?.ok) {
    const caps = await capabilities.json();
    conversion = caps.conversion;
    if (caps.lanModes) { lanModes = caps.lanModes; applyLanModes(); }
    if ($('browserNetworkTools')) $('browserNetworkTools').hidden = !caps.control;
  }
  paired = true;
  connected(true);
  const wasHidden = $('content').hidden;
  $('pair').hidden = true;
  $('content').hidden = false;
  if (wasHidden) requestAnimationFrame(() => window.scrollTo(0,0));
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
  renderBrowserMusicList();
  if (!remoteMode) {
    if (!queue.length) status('ホストのLAN共有で再生する項目を選択してください。','Choose the items to share on the host.');
    else status();
  }
  syncTransport();
}
function renderLocalLibrary() {
  const filter = $('browserFilter').value.trim().toLowerCase();
  const sortMode = $('browserSort')?.value || 'default';
  const filterType = $('browserFilterType')?.value || 'all';
  const viewMode = $('browserViewMode')?.value || 'list';
  const thumbSize = $('browserThumbSize')?.value || 'medium';
  const infoMode = $('browserInfoMode')?.value || 'detailed';
  if ($('browserSortDir')) $('browserSortDir').textContent = browserSortDir === 'desc' ? '↓' : '↑';
  const libEl = $('library');
  libEl.classList.remove('view-list','view-grid','view-compact','thumb-small','thumb-medium','thumb-large');
  libEl.classList.add('view-' + viewMode, 'thumb-' + thumbSize);

  const isVidItem = item => /\.(mp4|m4v|mov|webm|mkv|avi|wmv|ts|mpg|mpeg|ogv)$/i.test(item.name || '');
  const entries = queue.map((item, i) => ({ item, i })).filter(({ item }) => {
    if (filterType === 'video' && !isVidItem(item)) return false;
    if (filterType === 'audio' && isVidItem(item)) return false;
    const hay = `${item.name || ''} ${item.folder || ''} ${item.sourceType || ''}`.toLowerCase();
    return !filter || hay.includes(filter);
  });
  const dir = browserSortDir === 'desc' ? -1 : 1;
  if (sortMode === 'name') {
    entries.sort((a, b) => dir * (a.item.name || '').localeCompare(b.item.name || ''));
  } else if (sortMode === 'type') {
    entries.sort((a, b) => dir * ((a.item.sourceType || '').localeCompare(b.item.sourceType || '') || (a.item.name || '').localeCompare(b.item.name || '')));
  } else if (dir < 0) {
    entries.reverse();
  }

  libEl.replaceChildren(...entries.map(({ item, i }) => {
    const li = document.createElement('li');
    li.dataset.index = String(i);
    if (viewMode !== 'compact') {
      const box = document.createElement('span');
      box.className = 'media-thumb-box';
      box.setAttribute('aria-hidden', 'true');
      const isVid = /\.(mp4|m4v|mov|webm|mkv|avi|wmv|ts|mpg|mpeg|ogv)$/i.test(item.name || '');
      box.textContent = isVid ? '🎬' : '🎵';
      if (!item.youtube && !isVid) {
        const img = document.createElement('img');
        img.loading = 'lazy';
        img.alt = '';
        img.src = '/artwork/' + item.id;
        img.onerror = () => img.remove();
        box.append(img);
      }
      li.append(box);
    }
    const button = document.createElement('button');
    button.className = 'item-name';
    const titleSpan = document.createElement('span');
    titleSpan.className = 'item-title';
    titleSpan.textContent = item.name;
    if (item.sourceType === 'dlna' || item.sourceType === 'smb') {
      const badge = document.createElement('span');
      badge.className = 'source-badge';
      badge.textContent = item.sourceType.toUpperCase();
      titleSpan.append(badge);
    }
    button.append(titleSpan);
    if (infoMode === 'detailed') {
      const parts = [];
      const ext = (item.name || '').split('.').pop();
      if (ext && ext !== item.name && ext.length <= 5) parts.push(ext.toUpperCase());
      if (item.folder) parts.push(item.folder);
      if (parts.length) {
        const metaSpan = document.createElement('span');
        metaSpan.className = 'item-meta-line';
        metaSpan.textContent = parts.join(' · ');
        button.append(metaSpan);
      }
    }
    button.setAttribute('aria-current',i === index);
    button.onclick = () => select(i);
    li.append(button);
    return li;
  }));
}
for (const cid of ['browserSort', 'browserFilterType', 'browserViewMode', 'browserThumbSize', 'browserInfoMode']) {
  if ($(cid)) $(cid).onchange = renderLocalLibrary;
}
if ($('browserSortDir')) $('browserSortDir').onclick = () => { browserSortDir = browserSortDir === 'desc' ? 'asc' : 'desc'; renderLocalLibrary(); };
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
  syncShuffleLocalBtn();
  savePreferences();
};
function syncRepeatLocalBtn() {
  const mode = ['off','one','all'].includes($('repeatLocal').value) ? $('repeatLocal').value : 'off';
  const label = {off:tr('オフ','Off'),one:tr('1曲','Track'),all:tr('全曲','Queue')}[mode];
  const text = tr('リピート','Repeat')+' · '+label;
  const btn = $('repeatLocalBtn');
  if (!btn) return;
  btn.dataset.repeat = mode;
  btn.setAttribute('aria-pressed',String(mode !== 'off'));
  btn.setAttribute('aria-label',text);
  btn.title = text;
  if ($('repeatLocalOne')) $('repeatLocalOne').hidden = mode !== 'one';
  if ($('repeatLocalBtnLabel')) $('repeatLocalBtnLabel').textContent = text;
}
$('repeatLocal').onchange = () => { syncRepeatLocalBtn(); savePreferences(); };
if ($('repeatLocalBtn')) {
  $('repeatLocalBtn').onclick = () => {
    const choices = ['off','one','all'];
    $('repeatLocal').value = choices[(choices.indexOf($('repeatLocal').value)+1)%choices.length];
    syncRepeatLocalBtn();
    savePreferences();
  };
  syncRepeatLocalBtn();
}
if ($('playAllLocal')) $('playAllLocal').onclick = () => { if (queue.length) select(0); };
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
media.onplay = () => {
  syncTransport();
  if (brMusicBwActive && $('brMusicBwFollowPlay')?.checked) syncMusicBw();
};
media.onended = () => {
  syncTransport();
  if (brMusicBwActive && $('brMusicBwFollowPlay')?.checked) syncMusicBw();
  savePreferences(true);
  if ($('repeatLocal').value === 'one') select(index,{manual:false,position:0});
  else advance(1,false);
};
media.onpause = () => {
  syncTransport();
  if (brMusicBwActive && $('brMusicBwFollowPlay')?.checked) syncMusicBw();
  savePreferences(true);
};
media.ontimeupdate = () => {
  if (localSegment.length === 2 && media.currentTime >= localSegment[1]) media.currentTime = localSegment[0];
  const now = Date.now();
  if (now-lastSave > 2500) { lastSave = now; savePreferences(true); }
};
window.addEventListener('pagehide',() => savePreferences(true));
media.onvolumechange = () => {
  if (fade) return;
  brAmbienceLevels.music = media.volume;
  if ($('localVolume') && document.activeElement !== $('localVolume')) $('localVolume').value = String(media.muted ? 0 : media.volume);
  const musicSlider = $('brMixerGrid')?.querySelector('[data-mixer-ch="music"]');
  if (musicSlider) {
    musicSlider.value = String(media.volume);
    const out = musicSlider.parentElement?.querySelector('output');
    if (out) out.textContent = Math.round(media.volume * 100) + '%';
  }
  savePreferences();
};
if ($('localVolume')) {
  $('localVolume').oninput = () => {
    const v = Math.min(1,Math.max(0,Number($('localVolume').value) || 0));
    media.volume = v;
    if (v > 0 && media.muted) media.muted = false;
    brAmbienceLevels.music = v;
    savePreferences();
  };
}
$('browserTuning').oninput = () => {
  savePreferences();
  enableEffects().then(() => {
    applyEffects();
    if (brMusicBwActive && $('brMusicBwFollowTuning')?.checked) syncMusicBw();
  });
};
if ($('browserTuningMode')) $('browserTuningMode').oninput = $('browserTuning').oninput;
const syncLocalAmbienceSelect = () => {
  const mode = $('browserAmbience').value;
  const vol = Number($('browserAmbienceVolume').value);
  for (const [k] of brMixerChannels) if (k !== 'music' && k !== 'tone') brAmbienceLevels[k] = k === mode ? vol : 0;
  if ($('brRelaxScene')) $('brRelaxScene').value = '';
  renderBrowserMixer();
  savePreferences();
  enableEffects().then(applyEffects);
};
$('browserAmbience').oninput = syncLocalAmbienceSelect;
$('browserAmbienceVolume').oninput = syncLocalAmbienceSelect;
if ($('browserAmbience').value !== 'off') {
  brAmbienceLevels[$('browserAmbience').value] = Number($('browserAmbienceVolume').value) || .25;
}
let hostLibrarySnapshot = '';
function renderHostLibrary() {
  const queueItems = hostState?.queue || [];
  const lists = hostState?.lists || [];
  const show = Boolean(hostState?.control);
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
let hostSeekDragging = false, hostSeekLock = 0;
let hostVolumeDragging = false, hostVolumeLock = 0, hostVolumeThrottle = 0, hostVolumePending = null;
let hostSpeedLock = 0, hostSleepLock = 0, hostPollTimer = 0;
function renderHostState() {
  if (!remoteMode || !hostState) return;
  const now = Date.now();
  const canControl = Boolean(hostState.control);
  const external = Boolean(hostState.external);
  const duration = Number.isFinite(hostState.duration) && hostState.duration > 0 ? hostState.duration : 0;
  const currentPos = Number.isFinite(hostState.time) && hostState.time >= 0 ? hostState.time : 0;
  $('title').textContent = hostState.title || '—';
  $('hostDuration').value = time(duration);
  $('host').querySelector('[data-action=toggle]').textContent = hostState.playing ? '⏸' : '▶';
  $('seek').max = String(duration || 1);
  if (!hostSeekDragging && now > hostSeekLock) {
    $('seek').value = String(duration ? Math.min(duration,currentPos) : 0);
    $('hostTime').value = time(currentPos);
  }
  if (!hostVolumeDragging && now > hostVolumeLock && Number.isFinite(hostState.volume)) {
    $('volume').value = String(Math.min(1,Math.max(0,hostState.volume)));
  }
  if (document.activeElement !== $('hostSpeed') && now > hostSpeedLock) {
    speedOption($('hostSpeed'),hostState.speed ?? 1);
  }
  for (const el of $('host').querySelectorAll('input,button,select')) {
    el.disabled = el.closest('#hostLibrary,#hostSleepPanel,#hostMeditationPanel,#hostWorkoutPanel,#hostModes') ? !canControl : !canControl || external;
  }
  $('seek').disabled = !canControl || external || duration <= 0;
  $('hostSubtitle').setAttribute('aria-pressed',String(Boolean(hostState.subtitle?.enabled)));
  $('hostSubtitle').disabled = !canControl || external || !hostState.subtitle?.available;
  const hostQueueLen = (hostState.queue || []).length;
  const canShuffleHost = canControl && (hostQueueLen - (hostState.index >= 0 ? 1 : 0) >= 2);
  if ($('hostShuffle')) {
    const hostShuffleOn = Boolean(hostState.shuffle);
    const hostShuffleText = tr('シャッフル','Shuffle')+' · '+(hostShuffleOn ? tr('オン','On') : tr('オフ','Off'));
    $('hostShuffle').disabled = !canShuffleHost;
    $('hostShuffle').setAttribute('aria-pressed',String(hostShuffleOn));
    $('hostShuffle').setAttribute('aria-label',hostShuffleText);
    $('hostShuffle').title = hostShuffleText;
  }
  if ($('hostAddAllQueue')) $('hostAddAllQueue').disabled = !canControl;
  if ($('hostRepeat')) {
    const repeatMode = ['off','one','all'].includes(hostState.repeat) ? hostState.repeat : 'off';
    const repeatLabel = {off:tr('オフ','Off'),one:tr('1曲','Track'),all:tr('全曲','Queue')}[repeatMode];
    const repeatText = tr('リピート','Repeat')+' · '+repeatLabel;
    $('hostRepeat').disabled = !canControl;
    $('hostRepeat').dataset.repeat = repeatMode;
    $('hostRepeat').setAttribute('aria-pressed',String(repeatMode !== 'off'));
    $('hostRepeat').setAttribute('aria-label',repeatText);
    $('hostRepeat').title = repeatText;
    if ($('hostRepeatOne')) $('hostRepeatOne').hidden = repeatMode !== 'one';
    if ($('hostRepeatLabel')) $('hostRepeatLabel').textContent = repeatText;
  }
  if (canControl && hostState.sleep) {
    if (now > hostSleepLock) $('hostFinishTrack').checked = Boolean(hostState.sleep.finishTrack);
    $('hostSleepCancel').disabled = !hostState.sleep.active;
    $('hostSleepStatus').value = !hostState.sleep.active ? '' :
      hostState.sleep.waiting ? tr('曲の終了後に停止','Stops after track') : time(hostState.sleep.remaining);
  } else {
    $('hostSleepCancel').disabled = true;
    $('hostSleepStatus').value = '';
  }
  const meditationPanel = $('hostMeditationPanel');
  if (meditationPanel) {
    const med = canControl ? hostState.meditation : null;
    if (med) {
      const medPhaseLabel = med.paused ? tr('一時停止中','Paused') :
        med.phase === 'inhale' ? tr('吸う','Breathe in') :
        (med.phase === 'hold' || med.phase === 'holdIn' || med.phase === 'holdOut') ? tr('止める','Hold') :
        med.phase === 'exhale' ? tr('吐く','Breathe out') : tr('静坐','Stillness');
      $('hostMeditationStatus').value = !med.active ? '' : medPhaseLabel + ' · ' + time(med.remaining);
      meditationPanel.querySelectorAll('[data-meditation]').forEach(button => {
        const cmd = button.dataset.meditation;
        button.disabled = !canControl || (cmd === 'start' ? Boolean(med.active) : !med.active);
      });
    } else {
      $('hostMeditationStatus').value = '';
      meditationPanel.querySelectorAll('[data-meditation]').forEach(button => { button.disabled = !canControl; });
    }
  }
  const workoutPanel = $('hostWorkoutPanel');
  if (workoutPanel) {
    const wo = canControl ? hostState.workout : null;
    if (wo) {
      const woLabel = wo.announcing ? tr('音声を準備中','Preparing voice') : wo.paused ? tr('一時停止中','Paused') : (wo.exercise || tr('筋トレ','Workout'));
      $('hostWorkoutStatus').value = !wo.active ? '' : woLabel + ' · ' + time(wo.remaining);
      workoutPanel.querySelectorAll('[data-host-workout]').forEach(button => {
        const cmd = button.dataset.hostWorkout;
        button.disabled = !canControl || (cmd === 'start' ? Boolean(wo.active) : !wo.active);
      });
    } else {
      $('hostWorkoutStatus').value = '';
      workoutPanel.querySelectorAll('[data-host-workout]').forEach(button => { button.disabled = !canControl; });
    }
  }
  document.querySelectorAll('[data-host-purpose]').forEach(btn => {
    btn.setAttribute('aria-pressed',String(Boolean(canControl && btn.dataset.hostPurpose === hostState.purpose)));
    btn.disabled = !canControl;
  });
  if (canControl && now > hostSoundLock && !$('hostSoundPanel').contains(document.activeElement)) {
    $('hostTuning').value = String(hostState.tuning ?? 0);
    if ($('hostTuningHz') && hostState.tuningHz !== undefined) $('hostTuningHz').value = String(hostState.tuningHz);
    if ($('hostTuningSourceHz') && hostState.tuningSourceHz !== undefined) $('hostTuningSourceHz').value = String(hostState.tuningSourceHz);
    if ($('hostTuningSemitones') && hostState.tuningSemitones !== undefined) $('hostTuningSemitones').value = String(hostState.tuningSemitones);
    if ($('hostDetectedA4Out') && hostState.detectedA4) {
      $('hostDetectedA4Out').value = `A4 = ${hostState.detectedA4.a4Hz} Hz (${Math.round(hostState.detectedA4.confidence * 100)}%)`;
    }
    const nextAmbience = hostState.ambience || 'off';
    if (Array.from($('hostAmbience').options).some(opt => opt.value === nextAmbience)) $('hostAmbience').value = nextAmbience;
    if (hostState.ambience && hostState.ambience !== 'off' && Number.isFinite(hostState.ambienceVolume)) $('hostAmbienceVolume').value = String(hostState.ambienceVolume);
    const nextSound = JSON.stringify(hostState.sound || {});
    if (hostState.sound && nextSound !== hostSoundSnapshot) {
      hostSoundSnapshot = nextSound;
      hostSoundPanel.replace(hostState.sound);
    }
    if (hostState.gearSoundProfiles) {
      hostSoundPanel.setGearProfiles?.(hostState.gearSoundProfiles);
    }
  }
  if (canControl && (hostState.signalPath || hostState.meters)) {
    hostSoundPanel.updateTelemetry({signalPath:hostState.signalPath, meters:hostState.meters});
  }
  renderHostLibrary();
  if (!canControl) status('ホスト操作をデスクトップ側で許可してください。','Allow host control on the desktop.');
  else if (external) status('YouTubeプレイヤーで操作してください。','Use the YouTube player to control playback.');
  else status();
}
async function poll() {
  if (polling || $('content').hidden) return;
  polling = true;
  try {
    const response = await request(mirrorMode ? '/state?mirror=1' : '/state');
    if (!response) { if (paired) disconnect(); return; }
    if (response.status === 401) return disconnect(true);
    if (!response.ok) return;
    if (!paired) { await refresh(); return; }
    const nextAccessRevision = response.headers.get('X-Onigiri-Library-Revision');
    if (accessRevision !== undefined && nextAccessRevision !== accessRevision) await refresh();
    accessRevision = nextAccessRevision;
    hostState = await response.json();
    if (hostState.lanModes) { lanModes = hostState.lanModes; applyLanModes(); }
    if (mirrorMode && (performance.now() - mirrorLastSseAt > 3500)) {
      applyMirrorState(hostState);
    }
    if (!remoteMode) return;
    renderHostState();
  } finally { polling = false; }
}
function applyLanModes() {
  const showVideo = lanModes.video !== false;
  const showMusic = lanModes.music !== false;
  const showRelax = lanModes.relax !== false;
  const showMed = lanModes.meditation !== false;
  const showWorkout = lanModes.workout !== false;
  if ($('tabMusic')) $('tabMusic').hidden = !showMusic;
  if ($('tabRelax')) $('tabRelax').hidden = !showRelax;
  if ($('tabMeditation')) $('tabMeditation').hidden = !showMed;
  if ($('tabWorkout')) $('tabWorkout').hidden = !showWorkout;
  if ($('hostMeditationPanel')) $('hostMeditationPanel').hidden = !showMed;
  if ($('hostWorkoutPanel')) $('hostWorkoutPanel').hidden = !showWorkout;
  document.querySelectorAll('[data-host-purpose]').forEach(btn => {
    const p = btn.dataset.hostPurpose;
    if (p === 'video') btn.hidden = !showVideo;
    else if (p === 'music') btn.hidden = !showMusic;
    else if (p === 'relax') btn.hidden = !showRelax;
    else if (p === 'meditation') btn.hidden = !showMed;
    else if (p === 'workout') btn.hidden = !showWorkout;
  });
  if ((activeTab === 'music' && !showMusic) || (activeTab === 'relax' && !showRelax) || (activeTab === 'meditation' && !showMed) || (activeTab === 'workout' && !showWorkout)) {
    changeMode(false);
  }
}
function changeMode(tabOrHost) {
  const nextTab = typeof tabOrHost === 'boolean' ? (tabOrHost ? 'host' : 'local') : tabOrHost;
  activeTab = nextTab;
  remoteMode = nextTab === 'host';
  $('local').hidden = nextTab !== 'local';
  $('host').hidden = nextTab !== 'host';
  if ($('browserMusic')) $('browserMusic').hidden = nextTab !== 'music';
  if ($('browserRelax')) $('browserRelax').hidden = nextTab !== 'relax';
  if ($('browserMeditation')) $('browserMeditation').hidden = nextTab !== 'meditation';
  if ($('browserWorkout')) $('browserWorkout').hidden = nextTab !== 'workout';
  $('independent').setAttribute('aria-current',String(nextTab === 'local'));
  $('remote').setAttribute('aria-current',String(nextTab === 'host'));
  document.querySelectorAll('[data-browser-tab]').forEach(btn => {
    btn.setAttribute('aria-current',String(btn.dataset.browserTab === nextTab));
  });
  if (nextTab === 'host') {
    media.pause();
    $('browserEmbed').removeAttribute('src');
    $('browserEmbed').hidden = true;
    applyEffects();
    updateMediaSession();
    syncBrowserVisualizerLoop();
    if (hostState) renderHostState();
    poll();
  } else if (nextTab === 'local') {
    if (queue[index]?.youtube) select(index,{manual:false});
    applyEffects();
    updateMediaSession();
    syncBrowserVisualizerLoop();
    status();
  } else {
    if (nextTab === 'music') {
      renderBrowserMusicList();
      if (brVisualizerEnabled && !media.paused && !effects) enableEffects().then(applyEffects);
    }
    applyEffects();
    syncBrowserVisualizerLoop();
    status();
  }
}
$('remote').onclick = () => changeMode('host');
$('independent').onclick = () => changeMode('local');
document.querySelectorAll('[data-browser-tab]').forEach(btn => {
  btn.onclick = () => changeMode(btn.dataset.browserTab);
});
async function control(action,value = 0,body) {
  const allowExternal = ['selectTrack','selectList','sleep','purpose','meditation','workout','repeat','shuffleQueue','addAllToQueue'].includes(action);
  if (!hostState?.control || (!allowExternal && hostState.external)) return;
  const response = await request('/control',body ? {action} : {action,value},'POST',undefined,body);
  if (response?.status === 401) return disconnect(true);
  clearTimeout(hostPollTimer);
  hostPollTimer = setTimeout(() => poll(),140);
}
document.querySelectorAll('[data-action]').forEach(el => { el.onclick = () => control(el.dataset.action); });
document.querySelectorAll('[data-host-purpose]').forEach(el => {
  el.onclick = () => control('purpose',0,{purpose:el.dataset.hostPurpose});
});
document.querySelectorAll('[data-meditation]').forEach(el => {
  el.onclick = () => control('meditation',0,{command:el.dataset.meditation});
});
document.querySelectorAll('[data-host-workout]').forEach(el => {
  el.onclick = () => control('workout',0,{command:el.dataset.hostWorkout});
});
if ($('hostShuffle')) $('hostShuffle').onclick = () => control('shuffleQueue');
if ($('hostAddAllQueue')) $('hostAddAllQueue').onclick = () => control('addAllToQueue');
if ($('hostRepeat')) $('hostRepeat').onclick = () => {
  const choices = ['off','one','all'];
  const current = ['off','one','all'].includes(hostState?.repeat) ? hostState.repeat : 'off';
  const next = choices[(choices.indexOf(current)+1)%choices.length];
  control('repeat',0,{repeat:next});
};
const dropPlayableExt = /\.(mp4|m4v|mov|mkv|webm|avi|mpg|mpeg|mp3|m4a|aac|flac|wav|ogg|opus|wma)$/i;
const dropVideoExt = /\.(mp4|m4v|mov|mkv|webm|avi|mpg|mpeg)$/i;
async function collectDroppedFiles(dataTransfer) {
  const collected = [];
  async function walkEntry(entry) {
    if (!entry) return;
    if (entry.isFile) {
      const file = await new Promise(res => entry.file(res, () => res(null)));
      if (file && dropPlayableExt.test(file.name)) collected.push(file);
    } else if (entry.isDirectory) {
      const reader = entry.createReader();
      let batch;
      do {
        batch = await new Promise(res => reader.readEntries(res, () => res([])));
        for (const child of batch) await walkEntry(child);
      } while (batch.length);
    }
  }
  const itemsList = [...(dataTransfer?.items || [])];
  const entries = itemsList.map(it => it.webkitGetAsEntry?.()).filter(Boolean);
  if (entries.length) {
    for (const entry of entries) await walkEntry(entry);
  } else {
    for (const file of [...(dataTransfer?.files || [])]) {
      if (dropPlayableExt.test(file.name)) collected.push(file);
    }
  }
  return collected;
}
document.addEventListener('dragover',event => {
  if (!remoteMode && event.dataTransfer?.types?.includes('Files')) event.preventDefault();
});
document.addEventListener('drop',async event => {
  if (remoteMode || !event.dataTransfer?.files?.length) return;
  event.preventDefault();
  const dropped = await collectDroppedFiles(event.dataTransfer);
  if (!dropped.length) return;
  const startIdx = queue.length;
  for (const file of dropped) {
    queue.push({
      id:'drop-'+Math.random().toString(36).slice(2,10),
      name:file.name,
      localUrl:URL.createObjectURL(file),
      video:dropVideoExt.test(file.name)
    });
  }
  renderLocalLibrary();
  renderBrowserMusicList();
  select(startIdx);
});
function updateLocalABStatus() {
  if (!$('localABStatus')) return;
  $('localABStatus').value = localSegment.length === 2 ? `A ${time(localSegment[0])} – B ${time(localSegment[1])}` :
    localSegment.length === 1 ? `A ${time(localSegment[0])}` : '';
}
if ($('localPointA')) $('localPointA').onclick = () => { if (media.readyState >= 1) { localSegment = [media.currentTime]; updateLocalABStatus(); } };
if ($('localPointB')) $('localPointB').onclick = () => { if (localSegment.length && media.currentTime > localSegment[0]) { localSegment[1] = media.currentTime; updateLocalABStatus(); } };
if ($('localClearAB')) $('localClearAB').onclick = () => { localSegment = []; updateLocalABStatus(); };

// Browser Video Stage Adjustments & Screenshot
let brVideoRotation = 0;
function applyBrowserVideoTransform() {
  const mirror = $('brVideoMirror')?.checked;
  const bright = Number($('brVideoBrightness')?.value || 1);
  const contrast = Number($('brVideoContrast')?.value || 1);
  const sat = Number($('brVideoSaturation')?.value ?? 1);
  const zoom = Number($('brVideoZoom')?.value || 1);
  const aspect = $('brVideoAspect')?.value || 'auto';
  const parts = [];
  if (mirror) parts.push('scaleX(-1)');
  if (zoom !== 1) parts.push(`scale(${zoom})`);
  if (brVideoRotation) parts.push(`rotate(${brVideoRotation}deg)`);
  media.style.transform = parts.join(' ');
  const filters = [];
  if (bright !== 1) filters.push(`brightness(${bright})`);
  if (contrast !== 1) filters.push(`contrast(${contrast})`);
  if (sat !== 1) filters.push(`saturate(${sat})`);
  media.style.filter = filters.join(' ');
  if (aspect === 'cover') { media.style.objectFit = 'cover'; media.style.aspectRatio = ''; }
  else if (aspect && aspect !== 'auto') { media.style.objectFit = 'fill'; media.style.aspectRatio = aspect; }
  else { media.style.objectFit = ''; media.style.aspectRatio = ''; }
}
if ($('brVideoMirror')) {
  $('brVideoMirror').onchange = $('brVideoBrightness').oninput = $('brVideoContrast').oninput =
    $('brVideoSaturation').oninput = $('brVideoZoom').oninput = $('brVideoAspect').onchange = applyBrowserVideoTransform;
  $('brVideoRotate').onclick = () => { brVideoRotation = (brVideoRotation + 90) % 360; applyBrowserVideoTransform(); };
  $('brVideoReset').onclick = () => {
    $('brVideoMirror').checked = false; brVideoRotation = 0;
    $('brVideoBrightness').value = '1'; $('brVideoContrast').value = '1';
    $('brVideoSaturation').value = '1'; $('brVideoZoom').value = '1'; $('brVideoAspect').value = 'auto';
    applyBrowserVideoTransform();
  };
}
if ($('brStageShot')) {
  $('brStageShot').onclick = () => {
    if (!media.videoWidth) return;
    const c = document.createElement('canvas');
    c.width = media.videoWidth; c.height = media.videoHeight;
    c.getContext('2d').drawImage(media,0,0,c.width,c.height);
    const a = document.createElement('a');
    a.href = c.toDataURL('image/png');
    a.download = (queue[index]?.name || 'screenshot').replace(/\.[^.]+$/,'') + '.png';
    a.click();
  };
}

// Browser Music View + 8-Mode Visualizer + Synced Lyrics
function renderBrowserMusicList() {
  const listEl = $('brMusicQuickList');
  if (!listEl) return;
  listEl.replaceChildren(...queue.map((item,i) => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'item-name';
    btn.textContent = item.name;
    btn.setAttribute('aria-current',String(i === index));
    btn.onclick = () => select(i);
    li.append(btn);
    return li;
  }));
}
function renderBrowserVisualizerStyles() {
  if (!window.OnigiriVisualizer?.MODES) return;
  for (const id of ['brMusicVizStyle','brRelaxVizStyle','brMedVizStyle']) {
    const el = $(id);
    if (!el) continue;
    el.replaceChildren(...OnigiriVisualizer.MODES.map(s => new Option(tr(s.ja,s.en),s.id)));
    el.value = brVisualizerStyle;
    el.onchange = () => {
      brVisualizerStyle = el.value;
      for (const other of ['brMusicVizStyle','brRelaxVizStyle','brMedVizStyle']) if ($(other)) $(other).value = brVisualizerStyle;
    };
  }
}
renderBrowserVisualizerStyles();
function updateBrowserMusicLyrics() {
  const box = $('brMusicLyrics');
  if (!box || activeTab !== 'music') return;
  const tracks = Array.from(media.textTracks || []).filter(t => ['subtitles','captions'].includes(t.kind));
  if (tracks.length && !tracks.some(t => t.mode === 'showing' || t.mode === 'hidden')) tracks[0].mode = 'hidden';
  const track = tracks.find(t => t.cues?.length) || Array.from(media.textTracks || []).find(t => t.cues?.length);
  if (!track) {
    const placeholder = tr('字幕やLRCがあると、ここに歌詞が表示されます。','Load a subtitle or LRC file to see lyrics here.');
    if (box.textContent !== placeholder || box.children.length) box.textContent = placeholder;
    return;
  }
  const now = media.currentTime || 0;
  const cues = Array.from(track.cues);
  const active = cues.filter(c => c.startTime <= now && c.endTime > now).map(c => c.text).join('\n');
  const next = cues.find(c => c.startTime > now)?.text || '';
  const activeEl = document.createElement('div');
  activeEl.className = 'lyric-active';
  activeEl.textContent = active;
  activeEl.hidden = !active;
  const nextEl = document.createElement('div');
  nextEl.textContent = next;
  box.replaceChildren(activeEl,nextEl);
}
function drawBrowserVisualizers() {
  brVisualizerFrame = 0;
  if (!['music','relax','meditation'].includes(activeTab) || !brVisualizerEnabled) return;
  const canvas = activeTab === 'music' ? $('brMusicVisualizer') : activeTab === 'relax' ? $('brRelaxVisualizer') : $('brMedVisualizer');
  if (canvas && effects?.analyser && window.OnigiriVisualizer?.VisualizerRenderer) {
    brVisualizerRenderer ||= new OnigiriVisualizer.VisualizerRenderer();
    const cs = getComputedStyle(document.documentElement);
    const accent = cs.getPropertyValue('--accent').trim() || '#8b5cf6';
    const teal = cs.getPropertyValue('--teal').trim() || accent;
    const ink = cs.getPropertyValue('--ink').trim() || '#f1f5f9';
    const muted = cs.getPropertyValue('--muted').trim() || '#94a3b8';
    const line = cs.getPropertyValue('--line').trim() || '#262e3d';
    brVisualizerRenderer.render(canvas,effects.analyser,brVisualizerStyle,effects.context?.sampleRate || 48000,{
      accent,teal,ink,muted,line,
      playing:Boolean(!media.paused || browserBrainwave?.running || (brMedSession && !brMedSession.paused && brMedSession.sound && brMedSession.sound !== 'silent'))
    });
  }
  updateBrowserMusicLyrics();
  brVisualizerFrame = requestAnimationFrame(drawBrowserVisualizers);
}
function syncBrowserVisualizerLoop() {
  if ($('brMusicVisualizer')) $('brMusicVisualizer').hidden = !brVisualizerEnabled;
  if (['music','relax','meditation'].includes(activeTab) && brVisualizerEnabled) {
    if (!brVisualizerFrame) brVisualizerFrame = requestAnimationFrame(drawBrowserVisualizers);
  } else if (brVisualizerFrame) {
    cancelAnimationFrame(brVisualizerFrame);
    brVisualizerFrame = 0;
  }
}
if ($('brToggleVisualizer')) {
  $('brToggleVisualizer').onclick = () => {
    brVisualizerEnabled = !brVisualizerEnabled;
    $('brToggleVisualizer').setAttribute('aria-pressed',String(brVisualizerEnabled));
    if (brVisualizerEnabled && !effects) enableEffects().then(applyEffects);
    syncBrowserVisualizerLoop();
  };
  $('brMusicPrev').onclick = () => advance(-1);
  $('brMusicPlay').onclick = () => {
    if (brVisualizerEnabled && !effects) enableEffects().then(applyEffects);
    $('togglePlay').click();
  };
  $('brMusicNext').onclick = () => advance(1);
}
async function syncMusicBw() {
  if (!$('brMusicBwToggle')) return;
  const followPaused = Boolean($('brMusicBwFollowPlay')?.checked && (media.paused || media.ended));
  const shouldPlay = brMusicBwActive && !remoteMode && !followPaused;
  if (shouldPlay) {
    await enableEffects();
    let carrier = 528;
    if ($('brMusicBwFollowTuning')?.checked) {
      const t = Number($('browserTuning')?.value || 0);
      carrier = Math.round(528 * Math.pow(2,t / 1200));
    }
    browserBrainwave?.setParams({
      mode:'binaural',
      carrierHz:carrier,
      deltaHz:Number($('brMusicBwPreset').value || 10),
      gainLevel:Math.min(OnigiriBrainwave.MAX_SAFE_GAIN || .5,Number($('brMusicBwVol').value || .2) * .5)
    });
    effects?.setBrainwaveActive?.(true);
  } else if (browserRamping?.status !== 'running' && (brMixerMutes.tone || brAmbienceLevels.tone <= 0 || remoteMode)) {
    browserBrainwave?.stop();
    effects?.setBrainwaveActive?.(false);
  }
  syncBrowserVisualizerLoop();
}
if ($('brMusicBwToggle')) {
  $('brMusicBwToggle').onclick = () => {
    brMusicBwActive = !brMusicBwActive;
    $('brMusicBwToggle').setAttribute('aria-pressed',String(brMusicBwActive));
    syncMusicBw();
  };
  $('brMusicBwPreset').onchange = $('brMusicBwVol').oninput = $('brMusicBwFollowTuning').onchange = $('brMusicBwFollowPlay').onchange = () => {
    if (brMusicBwActive) syncMusicBw();
  };
}

// Browser Relaxation 12ch Mixer + Brainwave + Ramping + Sleep Timer
const brMixerChannels = [
  ['music','♫','音楽','Music'],['rain','♧','雨音','Rain'],['fire','♨','焚き火','Fireplace'],
  ['wind','≈','風','Wind'],['ocean','〰','波音','Ocean'],['brown','◌','ブラウン','Brown noise'],
  ['pink','✧','ピンク','Pink noise'],['forest','☘','森','Forest'],['stream','∿','小川','Stream'],
  ['fan','▥','換気扇','Fan'],['white','❄','ホワイト','White noise'],['tone','◈','トーン','Tone']
];
const brScenes = {
  rainyFocus:{ja:'雨の集中',en:'Rainy focus',levels:{rain:.55,forest:.25,brown:.2,tone:.15}},
  fireplaceCalm:{ja:'焚き火で休息',en:'Fireplace calm',levels:{fire:.65,rain:.25,brown:.2}},
  oceanDrift:{ja:'波音と深呼吸',en:'Ocean drift',levels:{ocean:.6,wind:.25,pink:.2,tone:.2}},
  deepForest:{ja:'深い森',en:'Deep forest',levels:{forest:.6,stream:.45,wind:.2}}
};
function syncBrowserRelaxSceneButtons() {
  const del = $('brRelaxSceneDelete');
  if (!del) return;
  const val = $('brRelaxScene')?.value || '';
  del.hidden = !(Array.isArray(preference.relaxScenes) && preference.relaxScenes.some(s => s.id === val));
}
function renderBrowserRelaxScenes() {
  const sel = $('brRelaxScene');
  if (!sel) return;
  const chosen = sel.value;
  sel.replaceChildren(new Option(tr('手動設定','Manual'),''));
  for (const [id,sc] of Object.entries(brScenes)) sel.append(new Option(tr(sc.ja,sc.en),id));
  for (const sc of (Array.isArray(preference.relaxScenes) ? preference.relaxScenes : [])) {
    sel.append(new Option(sc.name,sc.id));
  }
  sel.value = [...sel.options].some(o => o.value === chosen) ? chosen : '';
  syncBrowserRelaxSceneButtons();
}
function updateBrowserBwReadout() {
  const out = $('brBwReadout');
  if (!out || !window.OnigiriBrainwave) return;
  const carrier = Number($('brToneFreq')?.value || 528);
  const delta = Number($('brBwDelta')?.value || 10);
  const oct = Boolean($('brBwOctave')?.checked);
  const f = OnigiriBrainwave.computeFrequencies(carrier,delta,brBwMode,oct);
  out.value = brBwMode === 'binaural' ? `L ${f.left.toFixed(1)} Hz / R ${f.right.toFixed(1)} Hz` : `${f.left.toFixed(1)} Hz`;
}
function syncBrowserAmbience() {
  if (!effects) return;
  const master = Number($('brMixerMaster')?.value ?? 1);
  if ($('brMixerMasterLevel')) $('brMixerMasterLevel').value = Math.round(master * 100) + '%';
  if (remoteMode) {
    effects.setAmbienceMix?.({});
    if (browserBrainwave && browserRamping?.status !== 'running') {
      browserBrainwave.stop();
      effects.setBrainwaveActive?.(false);
    }
    updateBrowserBwReadout();
    return;
  }
  const mix = {};
  if (brMedSession) {
    if (!brMedSession.paused && brMedSession.sound && brMedSession.sound !== 'silent') mix[brMedSession.sound] = 0.45 * master * (brMedSession.fadeFactor ?? 1);
  } else {
    for (const [k] of brMixerChannels) {
      if (k !== 'music' && k !== 'tone') mix[k] = brMixerMutes[k] ? 0 : brAmbienceLevels[k] * master;
    }
  }
  if (effects.volume) {
    const musicGain = brMixerMutes.music ? 0 : 1;
    effects.volume.gain.setTargetAtTime(musicGain,effects.context.currentTime,.025);
  }
  effects.setAmbienceMix?.(mix);
  if (browserBrainwave) {
    const toneVol = brMixerMutes.tone ? 0 : brAmbienceLevels.tone * master;
    const carrier = Number($('brToneFreq')?.value || 528);
    const delta = Number($('brBwDelta')?.value || 10);
    const octaveDown = Boolean($('brBwOctave')?.checked);
    const toneShape = $('brBwToneShape')?.value || 'sine';
    const pulseShape = $('brBwPulseShape')?.value || 'soft';
    if (browserRamping?.status === 'running') {
      const rampBase = brMedSession?.rampingSynced
        ? (brMedSession.paused ? 0 : Math.max(.32, toneVol))
        : toneVol;
      browserRamping.updateControls({
        gainLevel:Math.min(OnigiriBrainwave.MAX_SAFE_GAIN || .5, rampBase * .5),
        toneShape,
        pulseShape
      });
      effects.setBrainwaveActive?.(true);
    } else if (toneVol > 0) {
      browserBrainwave.setParams({mode:brBwMode,carrierHz:carrier,deltaHz:delta,gainLevel:Math.min(OnigiriBrainwave.MAX_SAFE_GAIN || .5,toneVol * .5),octaveDown,toneShape,pulseShape});
      effects.setBrainwaveActive?.(true);
    } else if (brMusicBwActive) {
      syncMusicBw();
    } else {
      browserBrainwave.stop();
      effects.setBrainwaveActive?.(false);
    }
  }
  updateBrowserBwReadout();
  syncBrowserVisualizerLoop();
}
function renderBrowserMixer() {
  const grid = $('brMixerGrid');
  if (!grid) return;
  brAmbienceLevels.music = media.volume;
  grid.replaceChildren(...brMixerChannels.map(([id,sym,ja,en]) => {
    const card = document.createElement('div');
    card.className = 'br-mixer-ch';
    const symEl = document.createElement('span');
    symEl.textContent = sym;
    const range = document.createElement('input');
    range.type = 'range'; range.min = '0'; range.max = '1'; range.step = '.01';
    range.dataset.mixerCh = id;
    range.value = String(brAmbienceLevels[id]);
    const nameEl = document.createElement('strong');
    nameEl.textContent = tr(ja,en);
    const out = document.createElement('output');
    out.textContent = Math.round(brAmbienceLevels[id] * 100) + '%';
    const muteBtn = document.createElement('button');
    muteBtn.type = 'button';
    muteBtn.className = 'br-mixer-mute';
    muteBtn.setAttribute('aria-pressed',String(Boolean(brMixerMutes[id])));
    muteBtn.textContent = brMixerMutes[id] ? tr('消音中','Muted') : tr('消音','Mute');
    muteBtn.onclick = async () => {
      brMixerMutes[id] = !brMixerMutes[id];
      muteBtn.setAttribute('aria-pressed',String(brMixerMutes[id]));
      muteBtn.textContent = brMixerMutes[id] ? tr('消音中','Muted') : tr('消音','Mute');
      await enableEffects();
      syncBrowserAmbience();
    };
    range.oninput = async () => {
      brAmbienceLevels[id] = Number(range.value);
      out.textContent = Math.round(brAmbienceLevels[id] * 100) + '%';
      if (id === 'music') {
        media.volume = brAmbienceLevels.music;
        if (media.volume > 0 && media.muted) media.muted = false;
        if ($('localVolume')) $('localVolume').value = String(media.volume);
        savePreferences();
        return;
      }
      if ($('brRelaxScene')?.value) {
        $('brRelaxScene').value = '';
        syncBrowserRelaxSceneButtons();
      }
      if (brAmbienceLevels[id] > 0) await enableEffects();
      syncBrowserAmbience();
    };
    card.append(symEl,range,nameEl,out,muteBtn);
    return card;
  }));
}
renderBrowserRelaxScenes();
renderBrowserMixer();
updateBrowserBwReadout();
function renderBrowserRampingGraph() {
  const svg = $('brRampingGraph');
  if (!svg || !window.OnigiriRamping?.PRESETS) return;
  const preset = browserRamping?.preset || OnigiriRamping.PRESETS[$('brRampingPreset')?.value || 'deepMeditation'];
  if (!preset) return;
  const phases = preset.phases;
  const total = phases.reduce((s,p) => s + p.durationSec,0) || 1;
  const elapsed = browserRamping ? browserRamping.currentElapsed() : 0;
  const delta = browserRamping ? browserRamping.deltaAt(elapsed) : phases[0].startHz;
  svg.setAttribute('aria-valuemin','0');
  svg.setAttribute('aria-valuemax',String(total));
  svg.setAttribute('aria-valuenow',String(Math.round(elapsed)));
  const w = 320, h = 68, padX = 8, padY = 9, maxHz = 45;
  const xAt = sec => padX + (sec / total) * (w - padX * 2);
  const yAt = hz => h - padY - (Math.min(maxHz,Math.max(0,hz)) / maxHz) * (h - padY * 2);
  let t = 0;
  const pts = [`${xAt(0).toFixed(1)},${yAt(phases[0].startHz).toFixed(1)}`];
  for (const p of phases) {
    t += p.durationSec;
    pts.push(`${xAt(t).toFixed(1)},${yAt(p.endHz).toFixed(1)}`);
  }
  const cx = xAt(elapsed).toFixed(1), cy = yAt(delta).toFixed(1);
  svg.innerHTML = `<line x1="${padX}" y1="${h-padY}" x2="${w-padX}" y2="${h-padY}" stroke="var(--line)" stroke-width="1"/>`
    + `<polyline fill="none" stroke="var(--accent)" stroke-width="2.2" stroke-linejoin="round" points="${pts.join(' ')}"/>`
    + `<line x1="${cx}" y1="4" x2="${cx}" y2="${h-4}" stroke="var(--accent)" stroke-width="1.4" stroke-dasharray="3 2"/>`
    + `<circle cx="${cx}" cy="${cy}" r="3.4" fill="var(--accent)"/>`;
}
function updateBrowserRampingUI() {
  renderBrowserRampingGraph();
  const st = $('brRampingStatus');
  if (!st || !browserRamping) return;
  const running = browserRamping.status === 'running';
  const paused = browserRamping.status === 'paused';
  if (!running && !paused) {
    const p = browserRamping.preset;
    st.value = p ? `${time(browserRamping.totalSec)} · ${p.phases[0].startHz.toFixed(1)}→${p.phases.at(-1).endHz.toFixed(1)} Hz` : '';
    $('brRampingStart').hidden = false;
    $('brRampingStart').textContent = tr('開始','Start');
    $('brRampingPause').hidden = true;
    return;
  }
  $('brRampingStart').hidden = !paused;
  $('brRampingStart').textContent = paused ? tr('再開','Resume') : tr('開始','Start');
  $('brRampingPause').hidden = !running;
  const elapsed = browserRamping.currentElapsed();
  const rem = Math.max(0,Math.ceil(browserRamping.totalSec - elapsed));
  const ph = browserRamping.phaseAt(elapsed);
  const phLabel = ph ? tr(ph.labelJa,ph.labelEn) : '';
  st.value = `${phLabel ? phLabel + ' · ' : ''}${time(rem)} · Δ ${browserRamping.deltaAt(elapsed).toFixed(1)} Hz`;
}
renderBrowserRampingGraph();
if ($('brRampingPreset')) {
  $('brRampingPreset').onchange = () => {
    browserRamping?.setPreset($('brRampingPreset').value);
    updateBrowserRampingUI();
  };
  if ($('brRampingGraph')) {
    let brRampDrag = false;
    const seekBrRamp = e => {
      if (!browserRamping || !browserRamping.totalSec) return;
      const rect = $('brRampingGraph').getBoundingClientRect();
      if (!rect.width) return;
      const pad = 8 * (rect.width / 320);
      const frac = Math.min(1,Math.max(0,(e.clientX - rect.left - pad) / Math.max(1,rect.width - pad * 2)));
      browserRamping.seek(frac * browserRamping.totalSec);
      updateBrowserRampingUI();
    };
    $('brRampingGraph').addEventListener('pointerdown',e => { brRampDrag = true; $('brRampingGraph').setPointerCapture?.(e.pointerId); seekBrRamp(e); });
    $('brRampingGraph').addEventListener('pointermove',e => { if (brRampDrag) seekBrRamp(e); });
    $('brRampingGraph').addEventListener('pointerup',() => { brRampDrag = false; });
    $('brRampingGraph').addEventListener('pointercancel',() => { brRampDrag = false; });
    $('brRampingGraph').addEventListener('keydown',e => {
      if (!browserRamping || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
      e.preventDefault();
      const step = Math.max(5,Math.round(browserRamping.totalSec / 20));
      browserRamping.seek(browserRamping.currentElapsed() + (e.key === 'ArrowRight' ? step : -step));
      updateBrowserRampingUI();
    });
  }
  $('brRampingStart').onclick = async () => {
    await enableEffects();
    if (brAmbienceLevels.tone <= 0) brAmbienceLevels.tone = .35;
    if (brMixerMutes.tone) brMixerMutes.tone = false;
    renderBrowserMixer();
    if (browserRamping) {
      if (browserRamping.status === 'paused') {
        const master = Number($('brMixerMaster')?.value ?? 1);
        browserRamping.resume(Math.min(OnigiriBrainwave.MAX_SAFE_GAIN || .5,brAmbienceLevels.tone * master * .5));
      } else {
        browserRamping.setPreset($('brRampingPreset').value);
        browserRamping.endWithBell = Boolean($('brRampingBell')?.checked);
        const master = Number($('brMixerMaster')?.value ?? 1);
        browserRamping.updateControls({
          toneShape:$('brBwToneShape')?.value || 'sine',
          pulseShape:$('brBwPulseShape')?.value || 'soft'
        });
        browserRamping.start(Math.min(OnigiriBrainwave.MAX_SAFE_GAIN || .5,brAmbienceLevels.tone * master * .5));
      }
      effects?.setBrainwaveActive?.(true);
    }
    syncBrowserAmbience();
    updateBrowserRampingUI();
  };
  $('brRampingPause').onclick = () => {
    if (!browserRamping) return;
    if (browserRamping.status === 'running') browserRamping.pause();
    else if (browserRamping.status === 'paused') browserRamping.resume();
    updateBrowserRampingUI();
  };
  $('brRampingReset').onclick = () => { browserRamping?.reset(); syncBrowserAmbience(); updateBrowserRampingUI(); };
  if ($('brRampingBell')) $('brRampingBell').onchange = () => { if (browserRamping) browserRamping.endWithBell = Boolean($('brRampingBell').checked); };
}
document.querySelectorAll('[data-br-bw-mode]').forEach(btn => {
  btn.onclick = () => {
    brBwMode = btn.dataset.brBwMode;
    if (brBwMode === 'binaural' && Number($('brToneFreq')?.value || 528) > 600 && $('brBwOctave')) $('brBwOctave').checked = true;
    document.querySelectorAll('[data-br-bw-mode]').forEach(b => b.setAttribute('aria-current',String(b === btn)));
    syncBrowserAmbience();
  };
});
document.querySelectorAll('[data-br-bw-delta]').forEach(btn => {
  btn.onclick = () => {
    $('brBwDelta').value = btn.dataset.brBwDelta;
    $('brBwDeltaOut').value = Number(btn.dataset.brBwDelta).toFixed(1) + ' Hz';
    syncBrowserAmbience();
  };
});
document.querySelectorAll('[data-br-bw-gain]').forEach(btn => {
  btn.onclick = async () => {
    brAmbienceLevels.tone = Number(btn.dataset.brBwGain) || .2;
    brMixerMutes.tone = false;
    renderBrowserMixer();
    await enableEffects();
    syncBrowserAmbience();
  };
});
if ($('brBwLrCheck')) {
  $('brBwLrCheck').onclick = async () => {
    await enableEffects();
    if (!browserBrainwave) return;
    $('brBwLrCheck').disabled = true;
    status('L → R チャンネルを確認中…','Checking L → R channels…');
    browserBrainwave.testChannels(() => {
      $('brBwLrCheck').disabled = false;
      status('','');
    });
  };
}
if ($('brBwDelta')) $('brBwDelta').oninput = () => { $('brBwDeltaOut').value = Number($('brBwDelta').value).toFixed(1) + ' Hz'; syncBrowserAmbience(); };
if ($('brMixerMaster')) $('brMixerMaster').oninput = syncBrowserAmbience;
if ($('brToneFreq')) $('brToneFreq').onchange = () => {
  if (brBwMode === 'binaural' && Number($('brToneFreq').value) > 600 && $('brBwOctave')) $('brBwOctave').checked = true;
  syncBrowserAmbience();
};
if ($('brBwOctave')) $('brBwOctave').onchange = syncBrowserAmbience;
if ($('brBwToneShape')) $('brBwToneShape').onchange = syncBrowserAmbience;
if ($('brBwPulseShape')) $('brBwPulseShape').onchange = syncBrowserAmbience;
if ($('brRelaxScene')) {
  $('brRelaxScene').onchange = async () => {
    syncBrowserRelaxSceneButtons();
    const id = $('brRelaxScene').value;
    const preset = brScenes[id] || (preference.relaxScenes || []).find(s => s.id === id);
    if (!preset) return;
    const lvls = preset.levels || preset;
    for (const [k] of brMixerChannels) if (k !== 'music') {
      brAmbienceLevels[k] = Number(lvls?.[k]) || 0;
      brMixerMutes[k] = false;
    }
    if (preset.brainwave) {
      if (preset.brainwave.mode) {
        brBwMode = preset.brainwave.mode;
        document.querySelectorAll('[data-br-bw-mode]').forEach(b => b.setAttribute('aria-current',String(b.dataset.brBwMode === brBwMode)));
      }
      if (preset.brainwave.frequency && $('brToneFreq')) $('brToneFreq').value = String(preset.brainwave.frequency);
      if ($('brBwOctave')) $('brBwOctave').checked = Boolean(preset.brainwave.octaveDown);
      if (preset.brainwave.deltaHz && $('brBwDelta')) {
        $('brBwDelta').value = String(preset.brainwave.deltaHz);
        $('brBwDeltaOut').value = Number(preset.brainwave.deltaHz).toFixed(1) + ' Hz';
      }
      if (preset.brainwave.toneShape && $('brBwToneShape')) $('brBwToneShape').value = preset.brainwave.toneShape;
      if (preset.brainwave.pulseShape && $('brBwPulseShape')) $('brBwPulseShape').value = preset.brainwave.pulseShape;
    }
    renderBrowserMixer();
    await enableEffects();
    syncBrowserAmbience();
  };
}
if ($('brRelaxSceneSave')) {
  $('brRelaxSceneSave').onclick = () => {
    const raw = prompt(tr('シーン名','Scene name'));
    const name = raw ? raw.trim() : '';
    if (!name) return;
    const id = 'custom-' + Date.now().toString(36);
    preference.relaxScenes = Array.isArray(preference.relaxScenes) ? preference.relaxScenes : [];
    const levels = {};
    for (const [k] of brMixerChannels) if (k !== 'music') levels[k] = Number(brAmbienceLevels[k]) || 0;
    preference.relaxScenes.push({
      id,name,levels,
      brainwave:{
        mode:brBwMode,
        frequency:Number($('brToneFreq')?.value || 528),
        octaveDown:Boolean($('brBwOctave')?.checked),
        deltaHz:Number($('brBwDelta')?.value || 10),
        toneShape:$('brBwToneShape')?.value || 'sine',
        pulseShape:$('brBwPulseShape')?.value || 'soft'
      }
    });
    renderBrowserRelaxScenes();
    $('brRelaxScene').value = id;
    syncBrowserRelaxSceneButtons();
    savePreferences();
  };
}
if ($('brRelaxSceneDelete')) {
  $('brRelaxSceneDelete').onclick = () => {
    const id = $('brRelaxScene')?.value || '';
    if (!Array.isArray(preference.relaxScenes) || !preference.relaxScenes.some(s => s.id === id)) return;
    preference.relaxScenes = preference.relaxScenes.filter(s => s.id !== id);
    $('brRelaxScene').value = '';
    renderBrowserRelaxScenes();
    savePreferences();
  };
}
const turnBrowserMixerOff = includeMusic => {
  for (const [k] of brMixerChannels) if (k !== 'music') {
    brAmbienceLevels[k] = 0;
    brMixerMutes[k] = false;
  }
  if ($('browserAmbience')) $('browserAmbience').value = 'off';
  if ($('brRelaxScene')) { $('brRelaxScene').value = ''; syncBrowserRelaxSceneButtons(); }
  browserRamping?.reset?.();
  updateBrowserRampingUI();
  if (includeMusic) {
    media.pause();
    brMusicBwActive = false;
    if ($('brMusicBwToggle')) $('brMusicBwToggle').setAttribute('aria-pressed','false');
  }
  renderBrowserMixer();
  syncBrowserAmbience();
  savePreferences();
};
if ($('brRelaxAmbienceOff')) $('brRelaxAmbienceOff').onclick = () => turnBrowserMixerOff(false);
if ($('brRelaxAllOff')) $('brRelaxAllOff').onclick = () => turnBrowserMixerOff(true);

const brBreathingPatterns = {
  equal:[['inhale',4],['exhale',4]],
  short:[['inhale',3],['exhale',3]],
  longExhale:[['inhale',4],['exhale',6]],
  slow:[['inhale',5],['exhale',5]],
  box:[['inhale',4],['holdIn',4],['exhale',4],['holdOut',4]],
  relax:[['inhale',4],['holdIn',7],['exhale',8]],
  longBox:[['inhale',5],['holdIn',5],['exhale',5],['holdOut',5]],
  longExhaleWithHolds:[['inhale',4],['holdIn',2],['exhale',8],['holdOut',2]]
};
const brMedPresetDefaults = {
  breath1:{min:1,guideMin:1,closingMin:0,fadeSec:0,sound:'silent',bell:true},
  breath5:{min:5,guideMin:5,closingMin:0,fadeSec:0,sound:'rain',bell:true},
  still10:{min:10,guideMin:1,closingMin:1,fadeSec:0,sound:'silent',bell:true},
  sleep15:{min:15,guideMin:2,closingMin:0,fadeSec:60,sound:'rain',bell:false}
};
let brBreathAnimFrame = 0;
function applyBrowserBreathVisual(expansion) {
  const circle = $('brBreathCircle');
  if (!circle) return;
  const clamped = Math.min(1,Math.max(0,Number(expansion) || 0));
  circle.style.setProperty('--breath-scale',(1 + clamped * 0.12).toFixed(4));
  circle.style.setProperty('--breath-expand',clamped.toFixed(4));
}
function computeBrowserBreathingState(pattern, elapsedMs) {
  const raw = pattern === 'custom'
    ? [
        ['inhale',Math.min(10,Math.max(1,Math.round(Number($('brMedInhale')?.value) || 4)))],
        ['holdIn',Math.min(8,Math.max(0,Math.round(Number($('brMedHoldIn')?.value) || 0)))],
        ['exhale',Math.min(10,Math.max(1,Math.round(Number($('brMedExhale')?.value) || 6)))],
        ['holdOut',Math.min(8,Math.max(0,Math.round(Number($('brMedHoldOut')?.value) || 0)))]
      ]
    : (brBreathingPatterns[pattern] || brBreathingPatterns.equal);
  const phases = raw.filter(([,sec]) => sec > 0);
  const list = phases.length ? phases : brBreathingPatterns.equal;
  const cycle = list.reduce((s,[,sec]) => s + sec,0) || 8;
  let rem = (Math.max(0,Number(elapsedMs) || 0) / 1000) % cycle;
  let chosen = list[list.length - 1];
  for (const entry of list) {
    if (rem < entry[1]) { chosen = entry; break; }
    rem -= entry[1];
  }
  const [phase,dur] = chosen;
  const pos = Math.min(dur,Math.max(0,rem));
  const prog = dur > 0 ? Math.min(1,Math.max(0,pos / dur)) : 0;
  const remainSec = Math.max(1,Math.ceil(dur - pos - 1e-6));
  const expansion = phase === 'inhale' ? (0.5 - 0.5 * Math.cos(Math.PI * prog))
    : phase === 'holdIn' ? 1
    : phase === 'exhale' ? (0.5 + 0.5 * Math.cos(Math.PI * prog))
    : 0;
  return {phase,remainSec,progress:prog,expansion};
}
function isBrowserMedGuided(sess, elapsedMs, remMs) {
  if (!sess) return false;
  return elapsedMs < sess.guideMs || (sess.closingMs > 0 && remMs <= sess.closingMs);
}
function brBreathPhaseLabel(phase) {
  if (phase === 'inhale') return tr('吸う','Breathe in');
  if (phase === 'hold' || phase === 'holdIn' || phase === 'holdOut') return tr('止める','Hold');
  return tr('吐く','Breathe out');
}
function stepBrowserBreathAnim() {
  brBreathAnimFrame = 0;
  if (!brMedSession || brMedSession.paused) return;
  const now = Date.now();
  const remMs = brMedSession.end - now;
  if (remMs <= 0) { pollBrowserTimers(now); return; }
  const elapsedMs = now - brMedSession.startedAt;
  const guided = isBrowserMedGuided(brMedSession,elapsedMs,remMs);
  if (guided) {
    const bState = computeBrowserBreathingState(brMedSession.pattern,elapsedMs);
    applyBrowserBreathVisual(bState.expansion);
    if (bState.phase !== brMedSession.lastPhase || bState.remainSec !== brMedSession.lastRemainSec) {
      pollBrowserTimers(now);
    }
  } else {
    applyBrowserBreathVisual(0);
    if (brMedSession.lastPhase !== '') pollBrowserTimers(now);
  }
  if (brMedSession && !brMedSession.paused) brBreathAnimFrame = requestAnimationFrame(stepBrowserBreathAnim);
}
function ensureBrowserBreathAnim() {
  if (brMedSession && !brMedSession.paused && !brBreathAnimFrame) {
    brBreathAnimFrame = requestAnimationFrame(stepBrowserBreathAnim);
  } else if ((!brMedSession || brMedSession.paused) && brBreathAnimFrame) {
    cancelAnimationFrame(brBreathAnimFrame);
    brBreathAnimFrame = 0;
  }
}
function pollBrowserTimers(now = Date.now()) {
  if (brSleepTimer) {
    const rem = Math.max(0,Math.ceil((brSleepTimer.end - now) / 1000));
    const remText = time(rem);
    if ($('brSleepStatus')) $('brSleepStatus').value = remText;
    if ($('localSleepStatus')) $('localSleepStatus').value = remText;
    if (rem <= 0) {
      brSleepTimer = null;
      if ($('brSleepStatus')) $('brSleepStatus').value = '';
      if ($('localSleepStatus')) $('localSleepStatus').value = '';
      media.pause();
      turnBrowserMixerOff(true);
    }
  }
  if (brMedSession) {
    if (brMedSession.paused) {
      ensureBrowserBreathAnim();
      const pElapsed = Math.max(0,brMedSession.pausedAt - brMedSession.startedAt);
      const pRem = Math.max(0,brMedSession.end - brMedSession.pausedAt);
      const pGuided = isBrowserMedGuided(brMedSession,pElapsed,pRem);
      applyBrowserBreathVisual(pGuided ? computeBrowserBreathingState(brMedSession.pattern,pElapsed).expansion : 0);
      $('brBreathCircle').dataset.phase = 'paused';
      $('brBreathPhase').textContent = tr('一時停止中','Paused');
      $('brMedTimer').value = time(Math.ceil(pRem / 1000));
    } else {
      const remMs = Math.max(0,brMedSession.end - now);
      const rem = remMs / 1000;
      $('brMedTimer').value = time(Math.ceil(rem));
      const nextFade = brMedSession.fadeSec > 0 && rem < brMedSession.fadeSec ? Math.max(0,rem / brMedSession.fadeSec) : 1;
      if (Math.abs(nextFade - (brMedSession.fadeFactor ?? 1)) > 0.01) {
        brMedSession.fadeFactor = nextFade;
        syncBrowserAmbience();
      }
      if (rem <= 0) {
        if ($('brMedBell')?.checked) playBrowserBell(528);
        endBrowserMeditation();
      } else {
        const elapsedMs = Math.max(0,now - brMedSession.startedAt);
        const guided = isBrowserMedGuided(brMedSession,elapsedMs,remMs);
        const bState = guided ? computeBrowserBreathingState(brMedSession.pattern,elapsedMs) : null;
        const phase = bState ? bState.phase : '';
        if (phase && brMedSession.lastPhase !== phase) {
          const skipOverlap = Boolean(brMedSession.justRangStartBell);
          brMedSession.justRangStartBell = false;
          if ($('brMedCueSound')?.checked && !skipOverlap) {
            playBrowserBell(phase === 'inhale' ? 528 : phase === 'exhale' ? 396 : 432, 0.16, 0.12);
          }
        } else {
          brMedSession.justRangStartBell = false;
        }
        brMedSession.lastPhase = phase;
        brMedSession.lastRemainSec = bState ? bState.remainSec : 0;
        applyBrowserBreathVisual(bState ? bState.expansion : 0);
        $('brBreathCircle').dataset.phase = phase;
        $('brBreathPhase').textContent = guided ? `${brBreathPhaseLabel(phase)} · ${bState.remainSec}` : tr('静坐','Stillness');
        if (brMedSession.intervalSec > 0 && now >= brMedSession.nextBellAt && rem > 1) {
          playBrowserBell(528);
          brMedSession.nextBellAt += (Math.floor((now - brMedSession.nextBellAt) / (brMedSession.intervalSec * 1000)) + 1) * brMedSession.intervalSec * 1000;
        }
        ensureBrowserBreathAnim();
      }
    }
  }
  if (brWorkoutSession) {
    const step = brWorkoutSession.steps[brWorkoutSession.index];
    if (step) {
      if (brWorkoutSession.paused) {
        const rem = Math.max(0,(brWorkoutSession.stepEnd - brWorkoutSession.pausedAt) / 1000);
        $('brWorkoutPhase').textContent = tr('一時停止中','Paused');
        $('brWorkoutTime').value = time(Math.ceil(rem));
        $('brWorkoutProgress').value = Math.min(1,Math.max(0,1 - rem / step.duration));
      } else {
        const rem = Math.max(0,(brWorkoutSession.stepEnd - now) / 1000);
        $('brWorkoutPhase').textContent = step.phase;
        $('brWorkoutExercise').textContent = step.name;
        $('brWorkoutInstruction').textContent = step.instruction;
        $('brWorkoutTime').value = time(Math.ceil(rem));
        $('brWorkoutProgress').value = Math.min(1,Math.max(0,1 - rem / step.duration));
        const voiceLvl = $('brWorkoutVoiceLevel')?.value || 'detailed';
        if ($('brWorkoutVoice')?.checked && voiceLvl !== 'minimal' && step.duration >= 20 && !brWorkoutSession.tenSecAnnounced && rem <= 10.6 && rem > 3) {
          brWorkoutSession.tenSecAnnounced = true;
          speakBrowserWorkout(voiceLvl === 'detailed'
            ? tr('あと10秒です。フォームを保ちます。','10 seconds left. Keep your form.')
            : tr('あと10秒です。','10 seconds left.'));
        }
        if (rem <= 0) advanceBrowserWorkout();
      }
    }
  }
}
setInterval(pollBrowserTimers,250);
document.querySelectorAll('[data-br-sleep]').forEach(btn => {
  btn.onclick = () => {
    const min = Number(btn.dataset.brSleep);
    brSleepTimer = {end:Date.now() + min * 60000};
    pollBrowserTimers();
  };
});
const clearBrSleep = () => {
  brSleepTimer = null;
  if ($('brSleepStatus')) $('brSleepStatus').value = '';
  if ($('localSleepStatus')) $('localSleepStatus').value = '';
};
if ($('brSleepCancel')) $('brSleepCancel').onclick = clearBrSleep;
if ($('localSleepCancel')) $('localSleepCancel').onclick = clearBrSleep;

function playBrowserBell(freq = 528, duration = 1.8, peak = 0.22) {
  enableEffects().then(() => {
    if (!effects?.context) return;
    const ctx = effects.context, now = ctx.currentTime;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0.001,now);
    g.gain.exponentialRampToValueAtTime(peak,now + Math.min(0.04,duration * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001,now + duration);
    osc.connect(g).connect(effects.mix || ctx.destination);
    osc.onended = () => { osc.disconnect(); g.disconnect(); };
    osc.start(now); osc.stop(now + duration + 0.05);
  }).catch(() => {});
}
function endBrowserMeditation() {
  const synced = Boolean(brMedSession?.rampingSynced);
  brMedSession = null;
  ensureBrowserBreathAnim();
  applyBrowserBreathVisual(0);
  if (synced) {
    browserRamping?.reset?.();
    updateBrowserRampingUI();
  }
  syncBrowserAmbience();
  $('brBreathCircle').dataset.phase = '';
  $('brBreathPhase').textContent = tr('準備完了','Ready');
  $('brMedTimer').value = time(Math.min(120,Math.max(1,Number($('brMedMinutes')?.value) || 5)) * 60);
  $('brMedStart').hidden = false;
  $('brMedPause').hidden = $('brMedExtend').hidden = $('brMedEnd').hidden = true;
}
function matchingBrMedPreset() {
  const mins = Number($('brMedMinutes')?.value);
  const snd = $('brMedSound')?.value;
  const bell = Boolean($('brMedBell')?.checked);
  for (const [k,p] of Object.entries(brMedPresetDefaults)) {
    if (p.min === mins && p.sound === snd && p.bell === bell) return k;
  }
  return 'custom';
}
if ($('brMedPreset')) {
  $('brMedPreset').onchange = () => {
    const p = brMedPresetDefaults[$('brMedPreset').value];
    if (!p) return;
    $('brMedMinutes').value = String(p.min);
    $('brMedSound').value = p.sound;
    $('brMedBell').checked = p.bell;
    if (brMedSession) {
      brMedSession.sound = p.sound;
      brMedSession.fadeSec = p.fadeSec;
      syncBrowserAmbience();
    } else {
      $('brMedTimer').value = time(p.min * 60);
    }
  };
  $('brMedMinutes').oninput = () => {
    $('brMedPreset').value = matchingBrMedPreset();
    if (!brMedSession) {
      const mins = Math.min(120,Math.max(1,Number($('brMedMinutes').value) || 5));
      $('brMedTimer').value = time(mins * 60);
    }
  };
  $('brMedSound').onchange = () => {
    $('brMedPreset').value = matchingBrMedPreset();
    if (brMedSession) { brMedSession.sound = $('brMedSound').value; syncBrowserAmbience(); }
  };
  $('brMedBell').onchange = () => { $('brMedPreset').value = matchingBrMedPreset(); };
  $('brMedBellMin').oninput = () => {
    if (!brMedSession) return;
    const intervalSec = Math.max(0,Number($('brMedBellMin')?.value || 0)) * 60;
    brMedSession.intervalSec = intervalSec;
    brMedSession.nextBellAt = intervalSec > 0 ? Date.now() + intervalSec * 1000 : Infinity;
  };
  $('brMedPattern').onchange = () => {
    if ($('brMedCustomBreath')) $('brMedCustomBreath').hidden = $('brMedPattern').value !== 'custom';
    if (brMedSession) { brMedSession.pattern = $('brMedPattern').value; pollBrowserTimers(); }
  };
  for (const cid of ['brMedInhale','brMedHoldIn','brMedExhale','brMedHoldOut']) {
    if ($(cid)) $(cid).oninput = () => { if (brMedSession) pollBrowserTimers(); };
  }
}
if ($('brMedStart')) {
  $('brMedStart').onclick = async () => {
    const mins = Math.min(120,Math.max(1,Number($('brMedMinutes').value) || 5));
    const presetKey = $('brMedPreset')?.value || 'custom';
    const presetDef = brMedPresetDefaults[presetKey];
    const guideMs = presetDef ? presetDef.guideMin * 60000 : mins * 60000;
    const closingMs = presetDef ? presetDef.closingMin * 60000 : 0;
    const fadeSec = presetDef ? presetDef.fadeSec : 0;
    const fullGuide = guideMs >= mins * 60000 - 500 && closingMs === 0;
    const sound = $('brMedSound').value;
    const intervalSec = Math.max(0,Number($('brMedBellMin')?.value || 0)) * 60;
    const rampingSynced = Boolean($('brMedRampingSync')?.checked && window.OnigiriRamping?.PRESETS?.deepMeditation);
    await enableEffects();
    if (rampingSynced && browserRamping) {
      browserRamping.setPreset('deepMeditation');
      browserRamping.start(Math.min(OnigiriBrainwave.MAX_SAFE_GAIN || .5,.18));
      effects?.setBrainwaveActive?.(true);
    }
    const ringStart = Boolean($('brMedBell')?.checked);
    if (ringStart) playBrowserBell(528);
    const startNow = Date.now();
    brMedSession = {
      startedAt:startNow,end:startNow + mins * 60000,guideMs,closingMs,fadeSec,fadeFactor:1,fullGuide,
      sound,rampingSynced,justRangStartBell:ringStart,
      pattern:$('brMedPattern').value,paused:false,lastPhase:'',lastRemainSec:0,
      intervalSec,nextBellAt:intervalSec > 0 ? startNow + intervalSec * 1000 : Infinity
    };
    syncBrowserAmbience();
    $('brMedStart').hidden = true;
    $('brMedPause').hidden = $('brMedExtend').hidden = $('brMedEnd').hidden = false;
    $('brMedPause').textContent = tr('一時停止','Pause');
    pollBrowserTimers(startNow);
    syncBrowserVisualizerLoop();
  };
  $('brMedPause').onclick = () => {
    if (!brMedSession) return;
    if (brMedSession.paused) {
      const delta = Date.now() - brMedSession.pausedAt;
      brMedSession.startedAt += delta;
      brMedSession.end += delta;
      if (Number.isFinite(brMedSession.nextBellAt)) brMedSession.nextBellAt += delta;
      brMedSession.paused = false;
      if (brMedSession.rampingSynced && browserRamping?.status === 'paused') browserRamping.resume();
      $('brMedPause').textContent = tr('一時停止','Pause');
    } else {
      brMedSession.pausedAt = Date.now();
      brMedSession.paused = true;
      if (brMedSession.rampingSynced && browserRamping?.status === 'running') browserRamping.pause();
      $('brMedPause').textContent = tr('再開','Resume');
    }
    syncBrowserAmbience();
    pollBrowserTimers();
  };
  $('brMedExtend').onclick = () => {
    if (!brMedSession) return;
    brMedSession.end += 60000;
    if (brMedSession.fullGuide) brMedSession.guideMs += 60000;
    pollBrowserTimers();
  };
  $('brMedEnd').onclick = endBrowserMeditation;
}

// Browser Workout Coach (matches desktop workoutPlans & layout)
const brWorkoutPlans = {
  core:{ja:'体幹を作る',en:'Core stability',entries:[
    ['デッドバグ',30,'仰向けで腰を床に近づけ、呼吸を止めずに手足をゆっくり動かします。','Dead Bug','Lie on your back, keep your lower back pressed down, and move opposite arm and leg slowly while breathing.'],
    ['プランク',30,'頭からかかとまで一直線。お腹を引き締め、腰を反らさないでください。','Plank','Keep a straight line from head to heels. Brace your core and avoid arching your lower back.'],
    ['サイドプランク（右）',20,'右ひじを肩の下に置き、体を一直線に保ちます。','Side Plank (Right)','Place your right elbow under your shoulder and hold your body in a straight line.'],
    ['サイドプランク（左）',20,'左ひじを肩の下に置き、体を一直線に保ちます。','Side Plank (Left)','Place your left elbow under your shoulder and hold your body in a straight line.'],
    ['バードドッグ',30,'四つ這いで対角の手足を伸ばし、骨盤を安定させます。','Bird Dog','On hands and knees, extend opposite arm and leg while keeping your pelvis level.']
  ]},
  posture:{ja:'姿勢・肩まわり',en:'Posture and mobility',entries:[
    ['キャット・カウ',40,'背中を丸め、次に胸を開きます。呼吸に合わせてゆっくり動きます。','Cat-Cow','Round your back, then open your chest. Move slowly with your breath.'],
    ['肩回し',40,'肩をすくめず、大きな円を描くように回します。','Shoulder Rolls','Keep shoulders relaxed and roll them in wide, smooth circles.'],
    ['バードドッグ',30,'背中を長く保ち、腰をひねらないようにします。','Bird Dog','Keep your spine long and reach without twisting your hips.'],
    ['ヒップリフト',40,'かかとで床を押し、お尻を締めて骨盤を持ち上げます。','Glute Bridge','Press through your heels, squeeze your glutes, and lift your hips.']
  ]},
  lower:{ja:'下半身',en:'Lower body',entries:[
    ['スクワット',40,'足裏全体で床を押し、ひざとつま先の向きをそろえます。','Squat','Press through your whole foot and keep knees aligned with your toes.'],
    ['リバースランジ',40,'一歩後ろに引き、前足で床を押して戻ります。','Reverse Lunge','Step one foot back, lower with control, and push through your front foot to return.'],
    ['ヒップリフト',40,'腰を反らさず、お尻の力で持ち上げます。','Glute Bridge','Lift with your glutes without over-arching your lower back.'],
    ['カーフレイズ',30,'壁などで支え、かかとをゆっくり上げ下げします。','Calf Raises','Use a wall for balance and slowly raise and lower your heels.']
  ]},
  full:{ja:'全身',en:'Full body',entries:[
    ['スクワット',40,'胸を起こし、足裏で床を押します。','Squat','Keep your chest up and press evenly through your feet.'],
    ['腕立て伏せ',30,'体を一直線に保ち、無理ならひざを床につけます。','Push-Up','Keep your body in one line; rest your knees on the floor if needed.'],
    ['マウンテンクライマー',30,'肩の下に手を置き、腰を安定させて足を交互に動かします。','Mountain Climbers','Place hands under shoulders, keep hips steady, and alternate driving knees forward.'],
    ['バードドッグ',30,'体幹を安定させ、反動を使わずに動きます。','Bird Dog','Stabilize your core and extend smoothly without momentum.']
  ]},
  quick:{ja:'5分リセット',en:'Quick five-minute reset',entries:[
    ['スクワット',30,'呼吸を止めず、ゆっくり立ち上がります。','Squat','Keep breathing steadily and stand up with control.'],
    ['プランク',30,'お腹を引き締め、腰を反らさないでください。','Plank','Brace your core and keep your lower back neutral.'],
    ['休憩',30,'水分を取り、自然な呼吸で次の動きに備えます。','Rest','Take a sip of water and breathe naturally for the next movement.'],
    ['マウンテンクライマー',30,'無理のない速さで、姿勢を保ちます。','Mountain Climbers','Move at a comfortable pace while maintaining your posture.'],
    ['ストレッチ',60,'深く呼吸しながら、気持ちよく体を伸ばします。','Cool-down Stretch','Breathe deeply and lengthen your body within a comfortable range.']
  ]}
};
let brWorkoutGuideInstance = null;
function brMovementGuide() {
  const host = $('brWorkoutGuide');
  if (!host || typeof window.createWorkoutGuide !== 'function') return null;
  return brWorkoutGuideInstance ||= window.createWorkoutGuide(host,tr);
}
function buildBrowserWorkoutSteps(presetKey) {
  const plan = brWorkoutPlans[presetKey] || brWorkoutPlans.core;
  return plan.entries.map(([jaName,duration,jaInst,enName,enInst]) => ({
    phase:jaName === '休憩' ? tr('休憩','Rest') : jaName === 'ストレッチ' ? tr('整理・ストレッチ','Cool down') : tr('運動中','Exercise'),
    name:tr(jaName,enName || jaName),
    instruction:tr(jaInst,enInst || jaInst),
    duration,
    guideKey:jaName
  }));
}
function renderBrowserWorkoutPlan() {
  const planEl = $('brWorkoutPlan');
  if (!planEl) return;
  const presetKey = brWorkoutSession?.presetKey || $('brWorkoutPreset')?.value || 'core';
  const planDef = brWorkoutPlans[presetKey] || brWorkoutPlans.core;
  const steps = buildBrowserWorkoutSteps(presetKey);
  if (brWorkoutSession) brWorkoutSession.steps = steps;
  if ($('brWorkoutSummary')) $('brWorkoutSummary').textContent = tr(planDef.ja,planDef.en) + ' · ' + steps.length + tr('種目',' exercises');
  if ($('brWorkoutPreset')) $('brWorkoutPreset').disabled = Boolean(brWorkoutSession);
  const guide = brMovementGuide();
  planEl.replaceChildren(...steps.map((s,idx) => {
    const li = document.createElement('li');
    if (brWorkoutSession && idx === brWorkoutSession.index) li.className = 'active';
    const num = document.createElement('span');
    num.textContent = String(idx + 1).padStart(2,'0');
    const title = document.createElement('strong');
    title.textContent = s.name;
    const dur = document.createElement('small');
    dur.textContent = s.duration + tr('秒','s');
    li.append(num,title,dur);
    if (guide?.supports(s.guideKey)) {
      const preview = document.createElement('button');
      preview.type = 'button';
      preview.textContent = tr('動作を見る','View movement');
      preview.disabled = Boolean(brWorkoutSession);
      preview.onclick = () => guide.show(s.guideKey,false,s.name);
      li.append(preview);
    }
    return li;
  }));
  const activeStep = brWorkoutSession ? steps[brWorkoutSession.index] : null;
  guide?.show(activeStep?.guideKey,Boolean(brWorkoutSession?.paused),activeStep?.name || '');
  if (!brWorkoutSession) {
    $('brWorkoutPhase').textContent = tr('準備完了','Ready');
    $('brWorkoutExercise').textContent = tr(planDef.ja,planDef.en);
    $('brWorkoutInstruction').textContent = tr('開始すると、動作・呼吸・フォームを音声で案内します。','Start to hear guidance for movement, breathing and form.');
  }
}
function speakBrowserWorkout(text) {
  if (!$('brWorkoutVoice')?.checked || typeof speechSynthesis === 'undefined') return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = language === 'ja' ? 'ja-JP' : 'en-US';
    speechSynthesis.speak(u);
  } catch {}
}
function startBrowserWorkoutStep() {
  if (!brWorkoutSession) return;
  const step = brWorkoutSession.steps[brWorkoutSession.index];
  if (!step) {
    playBrowserBell(639);
    const voiceLvl = $('brWorkoutVoiceLevel')?.value || 'detailed';
    speakBrowserWorkout(voiceLvl === 'minimal'
      ? tr('筋トレ終了です。','Workout complete.')
      : tr('筋トレ終了です。お疲れさまでした。','Workout complete. Great work.'));
    endBrowserWorkout(true);
    return;
  }
  brWorkoutSession.stepEnd = Date.now() + step.duration * 1000;
  brWorkoutSession.tenSecAnnounced = false;
  $('brWorkoutPhase').textContent = step.phase;
  $('brWorkoutExercise').textContent = step.name;
  $('brWorkoutInstruction').textContent = step.instruction;
  renderBrowserWorkoutPlan();
  playBrowserBell(528, 0.45, 0.16);
  const voiceLvl = $('brWorkoutVoiceLevel')?.value || 'detailed';
  speakBrowserWorkout(voiceLvl === 'minimal'
    ? tr('{name}を開始します。','Start {name}.').replace('{name}',step.name)
    : `${step.name}。${step.instruction}`);
  pollBrowserTimers();
}
function advanceBrowserWorkout() {
  if (!brWorkoutSession) return;
  try { speechSynthesis?.cancel(); } catch {}
  brWorkoutSession.paused = false;
  if ($('brWorkoutPause')) $('brWorkoutPause').textContent = tr('一時停止','Pause');
  brWorkoutSession.index++;
  startBrowserWorkoutStep();
}
function endBrowserWorkout(completed = false) {
  brWorkoutSession = null;
  if (!completed) { try { speechSynthesis?.cancel(); } catch {} }
  $('brWorkoutTime').value = '00:00';
  $('brWorkoutProgress').value = 0;
  $('brWorkoutStart').hidden = false;
  $('brWorkoutPause').hidden = $('brWorkoutSkip').hidden = $('brWorkoutEnd').hidden = true;
  if ($('brWorkoutStatus')) {
    $('brWorkoutStatus').textContent = completed
      ? tr('完了しました。よく頑張りました。','Workout complete. Great work.')
      : tr('セッションを終了しました。','Workout ended.');
  }
  renderBrowserWorkoutPlan();
}
if ($('brWorkoutPreset')) {
  if (preference.workoutPreset && brWorkoutPlans[preference.workoutPreset]) $('brWorkoutPreset').value = preference.workoutPreset;
  if (preference.workoutVoiceLevel && $('brWorkoutVoiceLevel')) $('brWorkoutVoiceLevel').value = preference.workoutVoiceLevel;
  if (typeof preference.workoutVoice === 'boolean' && $('brWorkoutVoice')) $('brWorkoutVoice').checked = preference.workoutVoice;
  renderBrowserWorkoutPlan();
  $('brWorkoutPreset').onchange = () => { if (!brWorkoutSession) renderBrowserWorkoutPlan(); savePreferences(); };
  if ($('brWorkoutVoiceLevel')) $('brWorkoutVoiceLevel').onchange = () => savePreferences();
  if ($('brWorkoutVoice')) $('brWorkoutVoice').onchange = () => {
    if (!$('brWorkoutVoice').checked) { try { speechSynthesis?.cancel(); } catch {} }
    savePreferences();
  };
  $('brWorkoutStart').onclick = () => {
    const presetKey = $('brWorkoutPreset').value;
    if ($('brWorkoutStatus')) $('brWorkoutStatus').textContent = '';
    brWorkoutSession = {presetKey,steps:buildBrowserWorkoutSteps(presetKey),index:0,paused:false,stepEnd:0,tenSecAnnounced:false};
    $('brWorkoutStart').hidden = true;
    $('brWorkoutPause').hidden = $('brWorkoutSkip').hidden = $('brWorkoutEnd').hidden = false;
    $('brWorkoutPause').textContent = tr('一時停止','Pause');
    startBrowserWorkoutStep();
  };
  $('brWorkoutPause').onclick = () => {
    if (!brWorkoutSession) return;
    if (brWorkoutSession.paused) {
      brWorkoutSession.stepEnd += Date.now() - brWorkoutSession.pausedAt;
      brWorkoutSession.paused = false;
      $('brWorkoutPause').textContent = tr('一時停止','Pause');
      const step = brWorkoutSession.steps[brWorkoutSession.index];
      if (step) brMovementGuide()?.show(step.guideKey,false,step.name);
      if (($('brWorkoutVoiceLevel')?.value || 'detailed') !== 'minimal') speakBrowserWorkout(tr('再開します。','Resuming.'));
    } else {
      brWorkoutSession.pausedAt = Date.now();
      brWorkoutSession.paused = true;
      try { speechSynthesis?.cancel(); } catch {}
      $('brWorkoutPause').textContent = tr('再開','Resume');
      const step = brWorkoutSession.steps[brWorkoutSession.index];
      if (step) brMovementGuide()?.show(step.guideKey,true,step.name);
    }
    pollBrowserTimers();
  };
  $('brWorkoutSkip').onclick = advanceBrowserWorkout;
  $('brWorkoutEnd').onclick = () => endBrowserWorkout(false);
}
document.querySelectorAll('[data-sleep]').forEach(el => {
  el.onclick = () => {
    hostSleepLock = Date.now() + 900;
    control('sleep',0,{minutes:Number(el.dataset.sleep),finishTrack:$('hostFinishTrack').checked});
  };
});
$('hostFinishTrack').onchange = () => {
  hostSleepLock = Date.now() + 900;
  control('sleep',0,{finishTrack:$('hostFinishTrack').checked});
};
const endHostSeekDrag = () => { hostSeekDragging = false; };
$('seek').addEventListener('pointerdown',() => { hostSeekDragging = true; });
for (const event of ['pointerup','pointercancel','blur']) $('seek').addEventListener(event,endHostSeekDrag);
$('seek').oninput = () => {
  hostSeekDragging = true;
  hostSeekLock = Date.now() + 1200;
  $('hostTime').value = time(Number($('seek').value));
};
$('seek').onchange = () => {
  hostSeekDragging = false;
  hostSeekLock = Date.now() + 1200;
  const target = Number($('seek').value);
  $('hostTime').value = time(target);
  control('seek',target);
};
const endHostVolumeDrag = () => { hostVolumeDragging = false; };
$('volume').addEventListener('pointerdown',() => { hostVolumeDragging = true; });
for (const event of ['pointerup','pointercancel','blur']) $('volume').addEventListener(event,endHostVolumeDrag);
$('volume').oninput = () => {
  hostVolumeDragging = true;
  hostVolumeLock = Date.now() + 1200;
  hostVolumePending = Number($('volume').value);
  if (!hostVolumeThrottle) {
    hostVolumeThrottle = setTimeout(() => {
      hostVolumeThrottle = 0;
      if (hostVolumePending !== null) {
        const next = hostVolumePending;
        hostVolumePending = null;
        control('volume',next);
      }
    },80);
  }
};
$('volume').onchange = () => {
  hostVolumeDragging = false;
  hostVolumeLock = Date.now() + 1200;
  clearTimeout(hostVolumeThrottle);
  hostVolumeThrottle = 0;
  hostVolumePending = null;
  control('volume',Number($('volume').value));
};
$('hostSpeed').onchange = () => {
  hostSpeedLock = Date.now() + 900;
  control('speed',$('hostSpeed').value);
};
$('hostSubtitle').onclick = () => control('subtitle',0,{enabled:$('hostSubtitle').getAttribute('aria-pressed') !== 'true'});
const sendHostTuning = () => {
  hostSoundLock = Date.now() + 1200;
  control('tuning', 0, {
    preset:$('hostTuning').value,
    hz:Number($('hostTuningHz')?.value || 440),
    sourceHz:Number($('hostTuningSourceHz')?.value || 440),
    semitones:Number($('hostTuningSemitones')?.value || 0)
  });
};
$('hostTuning').onchange = sendHostTuning;
$('hostTuningHz')?.addEventListener('change', sendHostTuning);
$('hostTuningSourceHz')?.addEventListener('change', sendHostTuning);
$('hostTuningSemitones')?.addEventListener('change', sendHostTuning);
for (const id of ['browserTuningHz','browserTuningSourceHz','browserTuningSemitones']) {
  $(id)?.addEventListener('change', () => { savePreferences(); enableEffects().then(applyEffects); });
}
$('browserDetectA4Btn')?.addEventListener('click', async () => {
  await enableEffects();
  if (!effects?.preAnalyser || typeof OnigiriPitchDetector === 'undefined') return;
  const bins = new Float32Array(effects.preAnalyser.frequencyBinCount);
  effects.preAnalyser.getFloatFrequencyData(bins);
  const mag = new Float64Array(bins.length);
  for (let i = 0; i < bins.length; i++) mag[i] = Math.pow(10, Math.max(-100, bins[i]) / 20);
  const res = OnigiriPitchDetector.detectA4FromSpectrum(mag, effects.context.sampleRate, effects.preAnalyser.fftSize);
  if (res && res.confidence > 0.05) {
    $('browserDetectedA4Out').value = `A4 = ${res.a4Hz} Hz (${Math.round(res.confidence * 100)}%)`;
    if (Math.abs(res.a4Hz - 440) >= 0.5 && res.confidence >= 0.25) {
      $('browserTuningSourceHz').value = String(res.a4Hz);
      savePreferences(); applyEffects();
    }
  } else {
    $('browserDetectedA4Out').value = tr('検出中（再生してください）','Play audio to detect');
  }
});
setInterval(() => {
  if (!effects || !$('soundPanel')?.open) return;
  const preBins = new Uint8Array(effects.preAnalyser.frequencyBinCount);
  const postBins = new Uint8Array(effects.analyser.frequencyBinCount);
  const gonioSamples = new Float32Array(128);
  effects.preAnalyser.getByteFrequencyData(preBins);
  effects.analyser.getByteFrequencyData(postBins);
  effects.signalAnalyser.getFloatTimeDomainData(gonioSamples);
  soundPanel.updateTelemetry({
    signalPath:effects.getSignalPath({sourceRate:effects.context.sampleRate, deviceLabel:tr('この端末','This device')}),
    meters:effects.getMeters(),
    preBins, postBins, sampleRate:effects.context.sampleRate, gonioSamples
  });
}, 90);
let hostAmbienceThrottle = 0, hostAmbiencePending = null;
const sendHostAmbience = (immediate = false) => {
  hostSoundLock = Date.now() + 1200;
  const mode = $('hostAmbience').value;
  if (mode !== 'off' && Number($('hostAmbienceVolume').value) === 0) $('hostAmbienceVolume').value = .25;
  const payload = {mode,volume:Number($('hostAmbienceVolume').value)};
  if (immediate) {
    clearTimeout(hostAmbienceThrottle);
    hostAmbienceThrottle = 0;
    hostAmbiencePending = null;
    control('ambience',0,payload);
    return;
  }
  hostAmbiencePending = payload;
  if (!hostAmbienceThrottle) {
    hostAmbienceThrottle = setTimeout(() => {
      hostAmbienceThrottle = 0;
      if (hostAmbiencePending) {
        const next = hostAmbiencePending;
        hostAmbiencePending = null;
        control('ambience',0,next);
      }
    },80);
  }
};
$('hostAmbience').onchange = () => sendHostAmbience(true);
$('hostAmbienceVolume').oninput = () => sendHostAmbience(false);
$('hostAmbienceVolume').onchange = () => sendHostAmbience(true);
if ('mediaSession' in navigator) {
  const actions = {
    play:() => { if (!remoteMode && media.paused) $('togglePlay').click(); },
    pause:() => { if (!remoteMode && !media.paused) media.pause(); },
    previoustrack:() => { if (!remoteMode) advance(-1); },
    nexttrack:() => { if (!remoteMode) advance(1); },
    seekto:details => { if (!remoteMode && media.readyState >= 1 && Number.isFinite(details?.seekTime)) { media.currentTime = details.seekTime; updateMediaSession(); } }
  };
  for (const [name,handler] of Object.entries(actions)) {
    try { navigator.mediaSession.setActionHandler(name,handler); } catch {}
  }
}
let mirrorMode = false;
let mirrorSource = null;
let mirrorSyncingTrack = false;
let mirrorLastSeq = -1;
let mirrorLastSseAt = 0;
let mirrorLastSeekAt = 0;
let mirrorLastRateAt = 0;
let mirrorSmoothedDiff = 0;
let mirrorHasDiff = false;
let mirrorRateDir = 0;
let mirrorInitialSyncNeeded = false;

function resetMirrorTracking() {
  mirrorLastSeq = -1;
  mirrorLastSeekAt = 0;
  mirrorLastRateAt = 0;
  mirrorSmoothedDiff = 0;
  mirrorHasDiff = false;
  mirrorRateDir = 0;
}

function stopMirroring() {
  mirrorMode = false;
  mirrorSyncingTrack = false;
  mirrorInitialSyncNeeded = false;
  resetMirrorTracking();
  if (mirrorSource) {
    try { mirrorSource.close(); } catch {}
    mirrorSource = null;
  }
  if ($('mirrorToggle')) $('mirrorToggle').setAttribute('aria-pressed', 'false');
  if ($('mirrorResync')) $('mirrorResync').hidden = true;
  if ($('mirrorMute')) $('mirrorMute').hidden = true;
  if ($('mirrorStatus')) $('mirrorStatus').value = '';
  applyPlaybackSpeed();
}

function setMediaRateIfChanged(targetRate, perfNow) {
  if (!Number.isFinite(targetRate) || targetRate <= 0) return;
  if (Math.abs((media.playbackRate || 1) - targetRate) < 0.004) return;
  media.playbackRate = targetRate;
  mirrorLastRateAt = perfNow;
}

async function applyMirrorState(host, { forceResync = false, transportRttMs = 0 } = {}) {
  if (!mirrorMode || !host || !paired) return;
  if (!forceResync && Number.isFinite(host.seq) && host.seq > 0 && host.seq < mirrorLastSeq) return;
  if (Number.isFinite(host.seq) && host.seq > 0) mirrorLastSeq = host.seq;

  const perfNow = performance.now();
  const statusEl = $('mirrorStatus');
  if (!host.currentId) {
    if (!media.paused) media.pause();
    if (statusEl) statusEl.value = tr('ホスト待機中…', 'Waiting for host playback…');
    return;
  }
  let targetSlot = queue.findIndex(entry => entry.id === host.currentId);
  if (targetSlot < 0) {
    if (!mirrorSyncingTrack) {
      mirrorSyncingTrack = true;
      await refresh().catch(() => {});
      mirrorSyncingTrack = false;
    }
    targetSlot = queue.findIndex(entry => entry.id === host.currentId);
    if (targetSlot < 0) {
      if (statusEl) statusEl.value = tr('この項目は端末に共有されていません', 'Current host item is not shared to this device');
      return;
    }
  }

  const hostSpeed = Number.isFinite(host.speed) && host.speed > 0 ? host.speed : 1;
  // Use server-computed ageMs + one-way network latency so PC/phone clock skew never causes jumps
  const ageSec = Math.min(2.5, Math.max(0, ((Number(host.ageMs) || 0) + Math.max(0, transportRttMs * 0.5)) / 1000));
  const expectedTime = Math.max(0, (Number(host.time) || 0) + (host.playing ? ageSec * hostSpeed : 0));

  if (targetSlot !== index && !mirrorSyncingTrack) {
    mirrorSyncingTrack = true;
    resetMirrorTracking();
    mirrorInitialSyncNeeded = false;
    try {
      await select(targetSlot, { manual: false, position: expectedTime, autoplay: Boolean(host.playing) });
      mirrorLastSeekAt = performance.now();
    } finally {
      mirrorSyncingTrack = false;
    }
    return;
  }
  if (queue[index]?.youtube) {
    if (statusEl) statusEl.value = tr('YouTubeを同期表示中', 'Synced YouTube view');
    return;
  }
  if (media.readyState < 1 || media.seeking) return;

  if (host.playing && media.paused) {
    if (effects) effects.context.resume();
    // Align position cleanly right before starting playback
    if (Math.abs(expectedTime - (Number(media.currentTime) || 0)) > 0.35) {
      media.currentTime = Math.min(media.duration || expectedTime, expectedTime);
      mirrorLastSeekAt = perfNow;
      mirrorHasDiff = false;
    }
    setMediaRateIfChanged(hostSpeed, perfNow);
    media.play().catch(() => {
      if (statusEl) statusEl.value = tr('再生ボタンを押して音声を有効化してください', 'Tap Play to enable synced playback');
    });
    return;
  } else if (!host.playing && !media.paused) {
    media.pause();
  }

  // While actively playing, do not disturb buffering if future data isn't ready yet
  if (host.playing && media.readyState < 3 && !forceResync) return;

  const rawDiff = expectedTime - (Number(media.currentTime) || 0);
  mirrorSmoothedDiff = mirrorHasDiff ? (mirrorSmoothedDiff * 0.65 + rawDiff * 0.35) : rawDiff;
  mirrorHasDiff = true;

  const wantImmediateSeek = forceResync || mirrorInitialSyncNeeded ||
    (Boolean(host.seeked) && perfNow - mirrorLastSeekAt > 600);
  const wantPausedAlign = !host.playing && Math.abs(rawDiff) > 0.4 && (perfNow - mirrorLastSeekAt > 2000);
  const wantLargeDriftSeek = host.playing && Math.abs(mirrorSmoothedDiff) > 2.8 && (perfNow - mirrorLastSeekAt > 5000);

  if (wantImmediateSeek || wantPausedAlign || wantLargeDriftSeek) {
    mirrorInitialSyncNeeded = false;
    media.currentTime = Math.min(media.duration || expectedTime, expectedTime);
    mirrorLastSeekAt = perfNow;
    mirrorSmoothedDiff = 0;
    mirrorHasDiff = false;
    mirrorRateDir = 0;
    setMediaRateIfChanged(hostSpeed, perfNow);
  } else if (host.playing) {
    // Hysteresis soft-sync: ±2% gentle nudge only above 400ms drift; lock steady within 120ms
    if (mirrorRateDir === 0) {
      if (mirrorSmoothedDiff > 0.40) mirrorRateDir = 1;
      else if (mirrorSmoothedDiff < -0.40) mirrorRateDir = -1;
    } else if ((mirrorRateDir > 0 && mirrorSmoothedDiff < 0.12) || (mirrorRateDir < 0 && mirrorSmoothedDiff > -0.12)) {
      mirrorRateDir = 0;
    }
    const desiredRate = hostSpeed * (mirrorRateDir > 0 ? 1.02 : mirrorRateDir < 0 ? 0.98 : 1);
    if (mirrorRateDir === 0 || perfNow - mirrorLastRateAt > 1500) {
      setMediaRateIfChanged(desiredRate, perfNow);
    }
  } else {
    mirrorRateDir = 0;
    setMediaRateIfChanged(hostSpeed, perfNow);
  }

  if (statusEl) {
    statusEl.value = host.playing
      ? tr('同期中 · 誤差 {ms}ms', 'Synced · {ms}ms offset', { ms: Math.round(Math.abs(mirrorSmoothedDiff) * 1000) })
      : tr('ホスト一時停止中', 'Host paused');
  }
}

async function fetchAndSyncMirror(forceResync = false) {
  const t0 = performance.now();
  const res = await request('/state?mirror=1');
  const rtt = performance.now() - t0;
  if (!res?.ok || !mirrorMode) return;
  const data = await res.json();
  hostState = data;
  await applyMirrorState(data, { forceResync, transportRttMs: rtt });
}

function startMirroring() {
  mirrorMode = true;
  resetMirrorTracking();
  mirrorInitialSyncNeeded = true;
  if ($('mirrorToggle')) $('mirrorToggle').setAttribute('aria-pressed', 'true');
  if ($('mirrorResync')) $('mirrorResync').hidden = false;
  if ($('mirrorMute')) {
    $('mirrorMute').hidden = false;
    $('mirrorMute').setAttribute('aria-pressed', String(media.muted));
  }
  if ($('mirrorStatus')) $('mirrorStatus').value = tr('ホストに接続中…', 'Connecting to host…');
  if (typeof EventSource !== 'undefined') {
    try {
      mirrorSource = new EventSource('/events');
      mirrorSource.addEventListener('state', event => {
        try {
          mirrorLastSseAt = performance.now();
          const data = JSON.parse(event.data);
          hostState = data;
          applyMirrorState(data);
        } catch {}
      });
    } catch {}
  }
  fetchAndSyncMirror(true).catch(() => {});
}

if ($('mirrorToggle')) {
  $('mirrorToggle').onclick = () => {
    if (mirrorMode) stopMirroring();
    else startMirroring();
  };
}
if ($('mirrorResync')) {
  $('mirrorResync').onclick = () => {
    if (mirrorMode) fetchAndSyncMirror(true).catch(() => {});
  };
}
if ($('mirrorMute')) {
  $('mirrorMute').onclick = () => {
    media.muted = !media.muted;
    $('mirrorMute').setAttribute('aria-pressed', String(media.muted));
  };
}

renderLanguage();
if ($('brDlnaToggle') && $('brSmbToggle')) {
  let brDlnaServers = [];
  let brDlnaActive = null;
  let brDlnaStack = [{ id: '0', title: 'Root' }];
  let brDlnaItems = [];

  const renderBrCrumbs = (el, prefix, stack, count, onSelect) => {
    el.replaceChildren();
    if (prefix) {
      const p = document.createElement('span');
      p.textContent = `${prefix} · `;
      el.append(p);
    }
    stack.forEach((node, idx) => {
      if (idx > 0) {
        const sep = document.createElement('span');
        sep.textContent = '/';
        el.append(sep);
      }
      const isLast = idx === stack.length - 1;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'crumb-btn';
      btn.textContent = node.title;
      if (isLast) btn.setAttribute('aria-current', 'location');
      else btn.onclick = () => onSelect(idx);
      el.append(btn);
    });
    if (Number.isFinite(count)) {
      const c = document.createElement('span');
      c.textContent = ` (${count})`;
      el.append(c);
    }
  };

  const renderBrDlnaFolder = ({ containers = [], items = [] }) => {
    brDlnaItems = items;
    $('brDlnaUp').disabled = brDlnaStack.length <= 1;
    $('brDlnaAddAll').disabled = !items.length;
    renderBrCrumbs($('brDlnaStatus'), brDlnaActive?.name || 'DLNA', brDlnaStack, containers.length + items.length, idx => {
      brDlnaStack = brDlnaStack.slice(0, idx + 1);
      loadBrDlnaFolder(brDlnaStack[idx]);
    });
    const nodes = [];
    for (const c of containers) {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'item-name';
      btn.textContent = `📁 ${c.title}`;
      btn.onclick = () => {
        brDlnaStack.push({ id: c.id, title: c.title });
        loadBrDlnaFolder(brDlnaStack[brDlnaStack.length - 1]);
      };
      li.append(btn);
      nodes.push(li);
    }
    for (const item of items) {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'item-name';
      btn.textContent = `${item.mediaType === 'video' ? '🎬' : '🎵'} ${item.title}`;
      btn.onclick = async () => {
        const res = await request('/dlna/add', null, 'POST', undefined, {
          items: [item],
          serverName: brDlnaActive?.name || 'DLNA',
          shareToLan: true
        });
        if (!res?.ok) return;
        const data = await res.json();
        await refresh();
        const addedId = data.added?.[0]?.id;
        if (addedId) {
          const slot = queue.findIndex(entry => entry.id === addedId);
          if (slot >= 0) select(slot);
        }
      };
      li.append(btn);
      nodes.push(li);
    }
    if (!nodes.length) {
      const li = document.createElement('li');
      li.textContent = tr('表示できるメディアがありません。', 'No media items found.');
      nodes.push(li);
    }
    $('brDlnaList').replaceChildren(...nodes);
  };

  const loadBrDlnaFolder = async node => {
    if (!brDlnaActive) return;
    $('brDlnaStatus').textContent = tr('読み込み中…', 'Loading…');
    $('brDlnaList').replaceChildren();
    $('brDlnaAddAll').disabled = true;
    const res = await request('/dlna/browse', null, 'POST', undefined, {
      controlUrl: brDlnaActive.controlUrl,
      objectId: node.id
    });
    if (!res?.ok) {
      $('brDlnaStatus').textContent = tr('読み込みに失敗しました。', 'Failed to load folder.');
      return;
    }
    renderBrDlnaFolder(await res.json());
  };

  const scanBrDlna = async () => {
    $('brDlnaStatus').textContent = tr('DLNAサーバーを検索中…', 'Searching DLNA servers…');
    $('brDlnaServer').replaceChildren();
    $('brDlnaList').replaceChildren();
    $('brDlnaScan').disabled = true;
    try {
      const res = await request('/dlna/servers');
      if (!res?.ok) {
        $('brDlnaStatus').textContent = tr('検索に失敗しました。', 'Discovery failed.');
        return;
      }
      const data = await res.json();
      brDlnaServers = data.servers || [];
      if (!brDlnaServers.length) {
        $('brDlnaStatus').textContent = tr('DLNAサーバーが見つかりませんでした。', 'No DLNA servers found.');
        return;
      }
      for (const srv of brDlnaServers) {
        const opt = document.createElement('option');
        opt.value = srv.id;
        opt.textContent = srv.name;
        $('brDlnaServer').append(opt);
      }
      brDlnaActive = brDlnaServers[0];
      brDlnaStack = [{ id: '0', title: 'Root' }];
      await loadBrDlnaFolder(brDlnaStack[0]);
    } finally {
      $('brDlnaScan').disabled = false;
    }
  };

  $('brDlnaToggle').onclick = () => {
    const show = $('brDlnaPanel').hidden;
    $('brDlnaPanel').hidden = !show;
    if (show) {
      $('brSmbPanel').hidden = true;
      if (!brDlnaServers.length) scanBrDlna();
    }
  };
  $('brDlnaScan').onclick = scanBrDlna;
  $('brDlnaUp').onclick = () => {
    if (brDlnaStack.length > 1) {
      brDlnaStack.pop();
      loadBrDlnaFolder(brDlnaStack[brDlnaStack.length - 1]);
    }
  };
  $('brDlnaServer').onchange = () => {
    brDlnaActive = brDlnaServers.find(s => s.id === $('brDlnaServer').value) || null;
    brDlnaStack = [{ id: '0', title: 'Root' }];
    if (brDlnaActive) loadBrDlnaFolder(brDlnaStack[0]);
  };
  $('brDlnaAddAll').onclick = async () => {
    if (!brDlnaItems.length || !brDlnaActive) return;
    const res = await request('/dlna/add', null, 'POST', undefined, {
      items: brDlnaItems,
      serverName: brDlnaActive.name,
      shareToLan: true
    });
    if (res?.ok) {
      await refresh();
      $('brDlnaStatus').textContent = tr('{count} 件を共有ライブラリに追加しました。', 'Added {count} items.', { count: brDlnaItems.length });
    }
  };

  let brSmbRoot = '';
  let brSmbDir = '';
  let brSmbStack = [];
  let brSmbFiles = [];
  const SMB_HISTORY_KEY = 'onigiri_smb_history';
  const loadBrSmbHistory = () => {
    try {
      const raw = JSON.parse(localStorage.getItem(SMB_HISTORY_KEY) || '[]');
      return Array.isArray(raw) ? raw.filter(item => item && typeof item.target === 'string' && item.target.trim()) : [];
    } catch { return []; }
  };
  const saveBrSmbHistory = list => {
    try { localStorage.setItem(SMB_HISTORY_KEY, JSON.stringify(list.slice(0, 15))); } catch {}
  };
  const renderBrSmbHistory = () => {
    const box = $('brSmbHistory');
    if (!box) return;
    box.replaceChildren();
    const list = loadBrSmbHistory();
    list.forEach((entry, idx) => {
      const chip = document.createElement('span');
      chip.className = 'row';
      chip.style.gap = '.2rem';
      const pickBtn = document.createElement('button');
      pickBtn.type = 'button';
      pickBtn.textContent = entry.username ? `${entry.target} (${entry.username})` : entry.target;
      pickBtn.onclick = () => {
        if ($('brSmbTarget')) $('brSmbTarget').value = entry.target || '';
        if ($('brSmbUser')) $('brSmbUser').value = entry.username || '';
        if ($('brSmbPass')) $('brSmbPass').value = '';
        connectBrSmb();
      };
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.textContent = '×';
      delBtn.setAttribute('aria-label', tr('削除', 'Delete'));
      delBtn.onclick = () => {
        const next = loadBrSmbHistory();
        next.splice(idx, 1);
        saveBrSmbHistory(next);
        renderBrSmbHistory();
      };
      chip.append(pickBtn, delBtn);
      box.append(chip);
    });
  };
  const initialBrSmbHistory = loadBrSmbHistory();
  if (initialBrSmbHistory[0]) {
    if ($('brSmbTarget') && !$('brSmbTarget').value) $('brSmbTarget').value = initialBrSmbHistory[0].target || '';
    if ($('brSmbUser') && !$('brSmbUser').value) $('brSmbUser').value = initialBrSmbHistory[0].username || '';
  }
  renderBrSmbHistory();

  const loadBrSmbDir = async dirPath => {
    $('brSmbUp').disabled = brSmbStack.length <= 1;
    $('brSmbAddAll').disabled = true;
    $('brSmbList').replaceChildren();
    $('brSmbStatus').textContent = tr('読み込み中…', 'Loading…');
    const res = await request('/smb/browse', null, 'POST', undefined, { rootPath: brSmbRoot, dirPath });
    if (!res?.ok) {
      $('brSmbStatus').textContent = tr('読み込みに失敗しました。', 'Failed to load folder.');
      return;
    }
    const data = await res.json();
    brSmbDir = data.path;
    brSmbFiles = data.files || [];
    $('brSmbAddAll').disabled = !brSmbFiles.length;
    $('brSmbStatus').textContent = '';
    renderBrCrumbs($('brSmbCrumbs'), '', brSmbStack, (data.folders?.length || 0) + brSmbFiles.length, idx => {
      brSmbStack = brSmbStack.slice(0, idx + 1);
      loadBrSmbDir(brSmbStack[idx].path);
    });
    const nodes = [];
    for (const f of data.folders || []) {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'item-name';
      btn.textContent = `📁 ${f.name}`;
      btn.onclick = () => {
        brSmbStack.push({ path: f.path, title: f.name });
        loadBrSmbDir(f.path);
      };
      li.append(btn);
      nodes.push(li);
    }
    for (const file of brSmbFiles) {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'item-name';
      btn.textContent = `${file.mediaType === 'video' ? '🎬' : '🎵'} ${file.name}`;
      btn.onclick = async () => {
        const addRes = await request('/smb/add', null, 'POST', undefined, {
          paths: [file.path],
          rootPath: brSmbRoot,
          shareToLan: true
        });
        if (!addRes?.ok) return;
        const addData = await addRes.json();
        await refresh();
        const addedId = addData.added?.[0]?.id;
        if (addedId) {
          const slot = queue.findIndex(entry => entry.id === addedId);
          if (slot >= 0) select(slot);
        }
      };
      li.append(btn);
      nodes.push(li);
    }
    if (!nodes.length) {
      const li = document.createElement('li');
      li.textContent = tr('表示できるフォルダやメディアがありません。', 'No folders or media files found.');
      nodes.push(li);
    }
    $('brSmbList').replaceChildren(...nodes);
  };

  const connectBrSmb = async () => {
    const target = $('brSmbTarget').value.trim();
    if (!target) return;
    $('brSmbConnect').disabled = true;
    $('brSmbStatus').textContent = tr('SMB共有に接続中…', 'Connecting to SMB share…');
    try {
      const res = await request('/smb/connect', null, 'POST', undefined, {
        target,
        username: $('brSmbUser').value.trim(),
        password: $('brSmbPass').value,
        browseOnly: true
      });
      const data = res ? await res.json().catch(() => ({})) : {};
      if (!res?.ok) {
        $('brSmbStatus').textContent = data.error || tr('接続に失敗しました。', 'Connection failed.');
        return;
      }
      const cleanUser = $('brSmbUser').value.trim();
      const prevHist = loadBrSmbHistory();
      saveBrSmbHistory([
        { target, username: cleanUser, label: data.label || target },
        ...prevHist.filter(item => !(item.target === target && (item.username || '') === cleanUser))
      ]);
      renderBrSmbHistory();
      brSmbRoot = data.mountPath;
      brSmbStack = [{ path: brSmbRoot, title: data.label || target }];
      if ($('brSmbConnectPane')) $('brSmbConnectPane').hidden = true;
      if ($('brSmbBrowsePane')) $('brSmbBrowsePane').hidden = false;
      await loadBrSmbDir(brSmbRoot);
    } finally {
      $('brSmbConnect').disabled = false;
    }
  };

  const loadBrSmbMounts = async () => {
    const res = await request('/smb/mounts');
    if (!res?.ok) return;
    const data = await res.json();
    $('brSmbMounts').replaceChildren(...(data.mounts || []).map(m => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = `${m.host}/${m.share}`;
      btn.onclick = () => {
        $('brSmbTarget').value = `smb://${m.host}/${m.share}`;
        connectBrSmb();
      };
      return btn;
    }));
  };
  $('brSmbToggle').onclick = () => {
    const show = $('brSmbPanel').hidden;
    $('brSmbPanel').hidden = !show;
    if (show) {
      $('brDlnaPanel').hidden = true;
      loadBrSmbMounts();
    }
  };
  $('brSmbConnect').onclick = connectBrSmb;
  if ($('brSmbBack')) {
    $('brSmbBack').onclick = () => {
      if ($('brSmbBrowsePane')) $('brSmbBrowsePane').hidden = true;
      if ($('brSmbConnectPane')) $('brSmbConnectPane').hidden = false;
    };
  }
  if ($('brSmbUp')) {
    $('brSmbUp').onclick = () => {
      if (brSmbStack.length > 1) {
        brSmbStack.pop();
        loadBrSmbDir(brSmbStack[brSmbStack.length - 1].path);
      }
    };
  }
  if ($('brSmbAddAll')) {
    $('brSmbAddAll').onclick = async () => {
      if (!brSmbDir) return;
      const res = await request('/smb/add', null, 'POST', undefined, {
        folderPath: brSmbDir,
        rootPath: brSmbRoot,
        shareToLan: true
      });
      if (res?.ok) {
        const data = await res.json();
        await refresh();
        $('brSmbStatus').textContent = tr('{count} 件を共有ライブラリに追加しました。', 'Added {count} items.', { count: data.added?.length || 0 });
      }
    };
  }
}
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
