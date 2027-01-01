'use strict';
const $ = id => document.getElementById(id);
const api = window.onigiri;
if (api?.platform === 'darwin') document.documentElement.classList.add('platform-darwin');
const media = $('media');
const purposes = ['video','music','relax','meditation','workout'];
const complexityLevels = ['simple','standard','advanced'];
const drawerPages = ['queue','ai','audio'];
const queueViews = ['queue','lists','history','library'];
const themes = {light:['ライト','Light'],dark:['ダーク','Dark'],sepia:['セピア','Sepia'],midnight:['ミッドナイト','Midnight']};
const themeOrder = Object.keys(themes);
const ambienceModes = ['rain','fire','wind','ocean','brown','pink','forest','stream','fan','white'];
const toneFrequencies = [174,285,396,417,432,528,639,741,777,852,888,963];
const mixerFields = [...ambienceModes.map(name => name+'Volume'),'toneVolume'];
const outputProfiles = {
  speaker:{crossfeed:0,width:100,compressor:0,reverb:0,lowCut:0},
  headphones:{crossfeed:35,width:100,compressor:0,reverb:8,lowCut:0},
  night:{crossfeed:40,width:95,compressor:45,reverb:0,lowCut:60}
};
const defaults = {purpose:'video',complexity:'standard',drawerOpen:true,drawerFull:false,drawerWidth:0,musicBrowseTab:'queue',tab:'queue',queueView:'queue',librarySort:'name',librarySortDir:'asc',libraryFilterType:'all',libraryView:'list',libraryThumbSize:'medium',libraryInfoMode:'detailed',queueViewMode:'list',queueThumbSize:'medium',queueInfoMode:'detailed',language:OnigiriLocale.detect(navigator.languages?.length ? navigator.languages : navigator.language),theme:'dark',queue:[],index:-1,shuffle:false,history:[],positions:{},trackSettings:{},trackSoundMemory:{},albumSoundMemory:{},favorites:[],playCounts:{},visualizer:true,visualizerStyle:'spectrum',meditationStats:{sessions:0,minutes:0},meditationPresets:[],meditationHistory:[],workoutHistory:[],modeVisibility:{video:true,music:true,relax:true,meditation:true,workout:true},autoModeLibrary:{group:'name',sort:'name',sortDir:'asc',filterType:'all',viewMode:'grid',thumbSize:'medium',infoMode:'detailed'},lanModes:{video:true,music:true,relax:true,meditation:true,workout:true},smbHistory:[],rampingPresets:[],panicKey:'',panicKeys:[],globalPanicKeys:[],customShortcuts:{},lastNonOneSpeed:1.5,panicDisplay:'black',panicText:'',panicImage:'',skippedVersion:'',lists:[],notes:[],metadata:{},presets:{},activePreset:'',gearSoundProfiles:{},relaxScenes:[],mixerMutes:{},aiPromptHistory:[],audioDeviceId:'',deviceProfiles:{},deviceSoundProfiles:{},crossfadeSeconds:0,shadowingMode:false,watchFolders:[],folderIncludeSubfolders:false,folderMaxFiles:2000,trayOnClose:false,miniAlwaysOnTop:false,miniOpacity:1};
const workoutPlans = {
  core:{name:'体幹を作る',nameEn:'Core stability',entries:[
    ['デッドバグ',30,'仰向けで腰を床に近づけ、呼吸を止めずに手足をゆっくり動かします。','Dead Bug','Lie on your back, keep your lower back pressed down, and move opposite arm and leg slowly while breathing.'],
    ['プランク',30,'頭からかかとまで一直線。お腹を引き締め、腰を反らさないでください。','Plank','Keep a straight line from head to heels. Brace your core and avoid arching your lower back.'],
    ['サイドプランク（右）',20,'右ひじを肩の下に置き、体を一直線に保ちます。','Side Plank (Right)','Place your right elbow under your shoulder and hold your body in a straight line.'],
    ['サイドプランク（左）',20,'左ひじを肩の下に置き、体を一直線に保ちます。','Side Plank (Left)','Place your left elbow under your shoulder and hold your body in a straight line.'],
    ['バードドッグ',30,'四つ這いで対角の手足を伸ばし、骨盤を安定させます。','Bird Dog','On hands and knees, extend opposite arm and leg while keeping your pelvis level.']
  ]},
  posture:{name:'姿勢・肩まわり',nameEn:'Posture and mobility',entries:[
    ['キャット・カウ',40,'背中を丸め、次に胸を開きます。呼吸に合わせてゆっくり動きます。','Cat-Cow','Round your back, then open your chest. Move slowly with your breath.'],
    ['肩回し',40,'肩をすくめず、大きな円を描くように回します。','Shoulder Rolls','Keep shoulders relaxed and roll them in wide, smooth circles.'],
    ['バードドッグ',30,'背中を長く保ち、腰をひねらないようにします。','Bird Dog','Keep your spine long and reach without twisting your hips.'],
    ['ヒップリフト',40,'かかとで床を押し、お尻を締めて骨盤を持ち上げます。','Glute Bridge','Press through your heels, squeeze your glutes, and lift your hips.']
  ]},
  lower:{name:'下半身',nameEn:'Lower body',entries:[
    ['スクワット',40,'足裏全体で床を押し、ひざとつま先の向きをそろえます。','Squat','Press through your whole foot and keep knees aligned with your toes.'],
    ['リバースランジ',40,'一歩後ろに引き、前足で床を押して戻ります。','Reverse Lunge','Step one foot back, lower with control, and push through your front foot to return.'],
    ['ヒップリフト',40,'腰を反らさず、お尻の力で持ち上げます。','Glute Bridge','Lift with your glutes without over-arching your lower back.'],
    ['カーフレイズ',30,'壁などで支え、かかとをゆっくり上げ下げします。','Calf Raises','Use a wall for balance and slowly raise and lower your heels.']
  ]},
  full:{name:'全身',nameEn:'Full body',entries:[
    ['スクワット',40,'胸を起こし、足裏で床を押します。','Squat','Keep your chest up and press evenly through your feet.'],
    ['腕立て伏せ',30,'体を一直線に保ち、無理ならひざを床につけます。','Push-Up','Keep your body in one line; rest your knees on the floor if needed.'],
    ['マウンテンクライマー',30,'肩の下に手を置き、腰を安定させて足を交互に動かします。','Mountain Climbers','Place hands under shoulders, keep hips steady, and alternate driving knees forward.'],
    ['バードドッグ',30,'体幹を安定させ、反動を使わずに動きます。','Bird Dog','Stabilize your core and extend smoothly without momentum.']
  ]},
  quick:{name:'5分リセット',nameEn:'Quick five-minute reset',entries:[
    ['スクワット',30,'呼吸を止めず、ゆっくり立ち上がります。','Squat','Keep breathing steadily and stand up with control.'],
    ['プランク',30,'お腹を引き締め、腰を反らさないでください。','Plank','Brace your core and keep your lower back neutral.'],
    ['休憩',30,'水分を取り、自然な呼吸で次の動きに備えます。','Rest','Take a sip of water and breathe naturally for the next movement.'],
    ['マウンテンクライマー',30,'無理のない速さで、姿勢を保ちます。','Mountain Climbers','Move at a comfortable pace while maintaining your posture.'],
    ['ストレッチ',60,'深く呼吸しながら、気持ちよく体を伸ばします。','Cool-down Stretch','Breathe deeply and lengthen your body within a comfortable range.']
  ]}
};
const customBreathingFields = [
  ['breathingInhale', 'inhale'], ['breathingHoldIn', 'holdIn'],
  ['breathingExhale', 'exhale'], ['breathingHoldOut', 'holdOut']
];
const meditationFields = ['meditationMinutes','bellMinutes','bell','meditationEndBell','meditationFade','meditationGuideMinutes','meditationClosingMinutes','meditationGuideMinutesAdvanced','meditationStillMinutes','meditationClosingMinutesAdvanced','breathing','breathingPattern','breathingCueSound','breathingVoice','meditationRampingSync','sessionSound','meditationScene',...customBreathingFields.map(([id]) => id)];
const workoutFields = ['workoutPreset','workoutVoiceLevel','workoutVoiceEnabled'];
const fields = ['volume','fineSpeed','smartSpeed','pitch','subtitleOffset','subtitleSize','audioOffset','fade','fadeMs','normalize','tuning','tuningMode','tuningHz','tuningSourceHz','tuningSemitones','repeat','gaplessToggle',...mixerFields,'mixerMaster','toneFrequency','brainwaveOctave','brainwaveDelta','brainwaveToneShape','brainwavePulseShape','rampingPreset','rampingBell','musicBrainwavePreset','musicBrainwaveVol','musicBwFollowTuning','musicBwFollowPlay','sleepMinutes','finishTrack','sleepFadeSeconds','sessionMinutes',...meditationFields,'bellTone',...workoutFields];
const meditationDefaults = {
  breath1:{meditationMinutes:1,meditationGuideMinutes:1,meditationClosingMinutes:0,breathing:true,sessionSound:'silent',bell:true,meditationEndBell:true,meditationFade:0},
  breath5:{meditationMinutes:5,meditationGuideMinutes:5,meditationClosingMinutes:0,breathing:true,sessionSound:'rain',bell:true,meditationEndBell:true,meditationFade:0},
  still10:{meditationMinutes:10,meditationGuideMinutes:1,meditationClosingMinutes:1,breathing:true,sessionSound:'silent',bell:true,meditationEndBell:true,meditationFade:0},
  sleep15:{meditationMinutes:15,meditationGuideMinutes:2,meditationClosingMinutes:0,breathing:true,sessionSound:'rain',bell:false,meditationEndBell:false,meditationFade:60}
};
const builtInRelaxScenes = {
  rain:{name:'雨の夜',en:'Rainy night',levels:{rain:.55,brown:.08}},
  forest:{name:'森の静けさ',en:'Quiet forest',levels:{forest:.5,wind:.16}},
  ocean:{name:'波の呼吸',en:'Ocean breath',levels:{ocean:.55,wind:.08}},
  focus:{name:'集中',en:'Focus',levels:{brown:.28,pink:.12,toneVolume:.08}},
  stream:{name:'小川',en:'Mountain stream',levels:{stream:.52,forest:.1}}
};
const translatePage = OnigiriLocale.bind(document);
const items = new Map();
const subtitleSets = new Map();
const art = new Map();
const trackInfo = new Map();
let gapless, gaplessSeek = 0, gaplessAttempt = 0;
let sourceConversion, selectedAudio, configVersion = '1.0.0';
let state, config, current, generation = 0, sourceGeneration = 0, mini = false, fullScreen = false;
let editingPlaylistIndex = -1, lastSelectedLibraryId = null, lastCatalogIds = [];
const selectedLibraryIds = new Set();
const VIDEO_FILE_EXTS = new Set(['mp4','m4v','mov','mkv','webm','avi','wmv','ts','mpg','mpeg','ogv']);
const isVideoItem = item => {
  if (!item) return false;
  if (state?.metadata?.[item.id]?.hasVideo !== undefined) return Boolean(state.metadata[item.id].hasVideo);
  const ext = (item.ext || (item.name || '').split('.').pop() || '').toLowerCase();
  return VIDEO_FILE_EXTS.has(ext);
};
const isAutoMediaMode = () => purposes.every(p => state?.modeVisibility?.[p] === false);
function applyAutoModeLibrary() {
  const cfg = {...defaults.autoModeLibrary, ...(state?.autoModeLibrary || {})};
  if ($('group')) $('group').value = cfg.group;
  if ($('librarySort')) $('librarySort').value = cfg.sort;
  if ($('libraryFilterType')) $('libraryFilterType').value = cfg.filterType;
  if ($('libraryViewMode')) $('libraryViewMode').value = cfg.viewMode;
  if ($('libraryThumbSize')) $('libraryThumbSize').value = cfg.thumbSize;
  if ($('libraryInfoMode')) $('libraryInfoMode').value = cfg.infoMode;
  state.librarySort = cfg.sort;
  state.librarySortDir = cfg.sortDir === 'desc' ? 'desc' : 'asc';
  state.libraryFilterType = cfg.filterType;
  state.libraryView = cfg.viewMode;
  state.libraryThumbSize = cfg.thumbSize;
  state.libraryInfoMode = cfg.infoMode;
  state.queueView = 'library';
}
const autoPurposeForItem = item => {
  if (!item) return 'video';
  if (item.youtube) return 'video';
  if (current?.id === item.id && media && media.readyState >= 1) return media.videoWidth > 0 ? 'video' : 'music';
  return isVideoItem(item) ? 'video' : 'music';
};
let soundPanel, audio, audioPending, fadePromise, timer, session, workoutSession, segment = [], sleepFactor = 1, replayRate, activeLan, guideAudio, guideAudioContext, guideAudioSource, subtitleToggleSelection = '';
let breathAnimFrame = 0, sessionStarting = false, workoutStarting = false, lastWorkoutCacheProgress = null;
let workoutCacheKey = '', guideSpeechRevision = 0;
let saveTimeout, statusTimer, lastStatus = 0, lastPosition = 0, selectedTextTrack, draggedIndex;
let selectTarget, trackAnchor, tooltipTarget, tooltipTimer;
const tr = (jp,en,parameters) => OnigiriLocale.translate(state?.language || defaults.language,en,jp,parameters);
const clock = seconds => Number.isFinite(seconds) ? Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2,'0') : '0:00';
const delay = ms => new Promise(resolve => setTimeout(resolve,ms));
const limit = (value,min,max) => Math.min(max, Math.max(min,Number(value) || 0));
const value = id => $(id).type === 'checkbox' ? $(id).checked : $(id).value;
const write = (id,val) => { if ($(id).type === 'checkbox') $(id).checked = Boolean(val); else $(id).value = val; };
const status = (message, timeout = 0) => {
  clearTimeout(statusTimer);
  $('status').textContent = message;
  if (message && timeout > 0) {
    statusTimer = setTimeout(() => {
      if ($('status').textContent === message) $('status').textContent = '';
    },timeout);
  }
};
function showWorkoutCacheProgress(progress) {
  if (progress) lastWorkoutCacheProgress = progress;
  const currentProgress = progress || lastWorkoutCacheProgress;
  const target = $('workoutCacheStatus');
  if (!target) return;
  if (!value('workoutVoiceEnabled')) {
    target.textContent = tr('音声ガイド：オフ','Voice guidance: off');
    return;
  }
  const provider = state?.integrations?.tts?.provider || 'native';
  if (provider === 'native') {
    target.textContent = tr('音声ファイル：OS標準音声（待機中）','Voice guidance: System voice (ready)');
    return;
  }
  if (!currentProgress || currentProgress.state === 'idle') {
    target.textContent = tr('音声ファイル：待機中','Voice files: idle');
  } else if (currentProgress.state === 'started' || currentProgress.state === 'progress') {
    target.textContent = tr('音声ファイルを準備中… {done}/{total}','Preparing voice files… {done}/{total}',{done:currentProgress.completed || 0,total:currentProgress.total || 0});
  } else if (currentProgress.state === 'complete') {
    target.textContent = tr('音声ファイルの準備が完了しました。','Voice files are ready.');
  } else if (currentProgress.state === 'error') {
    target.textContent = tr('音声ファイルの生成に失敗しました。','Voice file generation failed.')+' '+(currentProgress.error || '');
  }
}
api.onTtsCacheProgress?.(showWorkoutCacheProgress);
function cancelGuideAudio() {
  guideSpeechRevision++;
  if (guideAudio) {
    guideAudio.pause();
    guideAudio.src = '';
    guideAudio = undefined;
  }
  try { guideAudioSource?.stop(); } catch {}
  guideAudioSource = undefined;
}
function prepareGuideAudio() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  guideAudioContext ||= new AudioContextClass();
  guideAudioContext.resume().catch(() => {});
  return guideAudioContext;
}
function speakImmediateNative(text) {
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = state?.language === 'ja' ? 'ja-JP' : 'en-US';
  speechSynthesis.speak(utterance);
}
async function playGeneratedGuide(result,revision) {
  const context = prepareGuideAudio();
  if (!context) throw Error('Web Audio is unavailable');
  const binary = Uint8Array.from(atob(result.data),character => character.charCodeAt(0));
  const buffer = await context.decodeAudioData(binary.buffer.slice(0));
  if (revision !== guideSpeechRevision) return false;
  try { guideAudioSource?.stop(); } catch {}
  guideAudioSource = context.createBufferSource();
  guideAudioSource.buffer = buffer;
  guideAudioSource.connect(context.destination);
  guideAudioSource.start();
  return true;
}
function speakGuidance(text,{cache = false} = {}) {
  cancelGuideAudio();
  const revision = guideSpeechRevision;
  const provider = state?.integrations?.tts?.provider || 'native';
  const style = state?.integrations?.tts?.style || 'auto';
  const voiceGender = state?.integrations?.tts?.voiceGender || 'auto';
  const speakNative = () => {
    speakImmediateNative(text);
    return Promise.resolve({ok:true,mode:'native'});
  };
  if (provider === 'native' || !api.ttsSpeak) {
    return speakNative();
  }
  // Resume the audio context during the user gesture that starts a session.
  // This prevents Chromium's autoplay policy from blocking generated audio
  // after the asynchronous local model request completes.
  prepareGuideAudio();
  return api.ttsSpeak(text,state?.language === 'ja' ? 'ja' : 'en',style,voiceGender,cache).then(async result => {
    if (revision !== guideSpeechRevision) return {ok:false,mode:'cancelled'};
    if (!result?.ok) {
      const detail = result.detail ? ' '+String(result.detail).replace(/\s+/g,' ').slice(-240) : '';
      status(tr('音声ガイドを再生できませんでした。OS標準音声に切り替えます。','Voice guidance could not be played. Falling back to OS speech.')+detail,7000);
      return speakNative();
    }
    if (result.mode === 'native') return speakNative();
    try {
      return await playGeneratedGuide(result,revision) ? {ok:true,mode:'audio'} : {ok:false,mode:'cancelled'};
    } catch (error) {
      if (revision !== guideSpeechRevision) return {ok:false,mode:'cancelled'};
      status(tr('生成音声を再生できませんでした。OS標準音声に切り替えます。','Generated audio could not be played. Falling back to OS speech.')+' '+error.message,7000);
      return speakNative();
    }
  }).catch(error => {
    if (revision !== guideSpeechRevision) return {ok:false,mode:'cancelled'};
    status(tr('音声ガイドでエラーが発生しました。OS標準音声に切り替えます。','Voice guidance failed. Falling back to OS speech.')+' '+error.message,7000);
    return speakNative();
  });
}
function workoutCountdownMessage(text) {
  // Cancel any in-flight generated or native utterance first so two voices never overlap,
  // and speak immediately via OS TTS so time-critical "10 seconds left" cues land on time.
  cancelGuideAudio();
  speakImmediateNative(text);
}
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
let contextAnchor;
function openContextMenu(entries, event, anchor) {
  const menu = $('contextMenu');
  if (!menu) return;
  hideTooltip();
  contextAnchor = anchor;
  menu.replaceChildren(...entries.map(entry => {
    if (entry.separator) return element('div',null,'context-menu-separator');
    const item = button(entry.label,() => {
      menu.hidePopover();
      entry.action?.();
    },entry.danger ? 'context-menu-danger' : undefined);
    item.setAttribute('role','menuitem');
    item.disabled = Boolean(entry.disabled);
    return item;
  }));
  menu.style.visibility = 'hidden';
  if (!menu.matches(':popover-open')) menu.showPopover();
  const bounds = menu.getBoundingClientRect(), edge = 8;
  if (event && (event.clientX || event.clientY)) {
    menu.style.left = Math.max(edge,Math.min(event.clientX + 2,window.innerWidth-bounds.width-edge))+'px';
    menu.style.top = Math.max(edge,Math.min(event.clientY + 2,window.innerHeight-bounds.height-edge))+'px';
  } else {
    placeFloating(menu,anchor,'start');
  }
  menu.style.visibility = '';
  menu.querySelector('[role=menuitem]:not(:disabled)')?.focus({preventScroll:true});
}
async function clearLibrary() {
  await api.clearLibrary();
  items.clear();
  state.queue = [];
  state.index = -1;
  state.history = [];
  state.positions = {};
  state.favorites = [];
  state.playCounts = {};
  state.external = {};
  clearCurrent();
  renderLists();
  await save(true);
}
let actions;
function mediaViewMenuItems(view) {
  if (view === 'library') {
    const allIds = [...items.values()].filter(item => !item.missing).map(item => item.id);
    return [
      {label:tr('ファイルを追加','Open files'),action:() => $('open').click()},
      {label:tr('フォルダを開く','Open folder'),action:() => $('openFolder').click()},
      {label:tr('URLを開く','Open URL'),action:() => $('url').click()},
      {separator:true},
      {label:tr('すべてキューに追加','Add all to queue'),disabled:!allIds.length,action:() => appendToQueue(allIds)},
      {label:tr('ライブラリをクリア','Clear library'),danger:true,disabled:!items.size,action:async () => {
        if (!confirm(tr('ライブラリの登録と再生キューを消去します。元の動画・音声ファイルは削除しません。続けますか？','Clear library registrations and the playback queue? Original media files are not deleted.'))) return;
        await clearLibrary();
        status(tr('ライブラリを消去しました。','Library cleared.'));
      }}
    ];
  }
  if (view === 'queue') return [
    {label:tr('シャッフル','Shuffle'),disabled:state.queue.length < 2,action:() => actions.shuffleQueue()},
    {label:tr('キューを保存','Save queue as playlist'),disabled:!state.queue.length,action:() => actions.listSave()},
    {separator:true},
    {label:tr('消去','Clear queue'),danger:true,disabled:!state.queue.length,action:() => actions.clearQueue()}
  ];
  if (view === 'lists') return [
    {label:tr('キューを保存','Save queue as playlist'),disabled:!state.queue.length,action:() => actions.listSave()},
    {label:tr('M3U8読込','Import M3U8'),action:() => $('m3uFile').click()},
    {separator:true},
    {label:tr('プレイリストをクリア','Clear playlists'),danger:true,disabled:!state.lists.length,action:() => {
      if (!confirm(tr('保存済みのプレイリストをすべて削除しますか？','Delete all saved playlists?'))) return;
      state.lists = []; renderLists(); save();
      status(tr('プレイリストを消去しました。','Playlists cleared.'));
    }}
  ];
  if (view === 'history') return [
    {label:tr('履歴を消去','Clear history'),danger:true,disabled:!state.history.length,action:() => actions.clearHistory()}
  ];
  return [];
}
function option(label,val) { return new Option(label,val); }
const thumbPending = new Set();
const thumbFailed = new Set();
const thumbQueue = [];
let thumbRunning = false;

function applyThumbToDom(id, dataUrl) {
  if (!dataUrl) return;
  for (const box of document.querySelectorAll(`.media-thumb-box[data-thumb-id="${CSS.escape(id)}"]`)) {
    let img = box.querySelector('img');
    if (!img) {
      img = document.createElement('img');
      img.alt = '';
      box.append(img);
    }
    img.src = dataUrl;
  }
}

function captureVideoThumb(item) {
  return new Promise(resolve => {
    if (!item || item.youtube || item.missing) return resolve('');
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';
    let settled = false;
    const finish = url => {
      if (settled) return;
      settled = true;
      clearTimeout(timerId);
      video.onloadeddata = null;
      video.onseeked = null;
      video.onerror = null;
      video.removeAttribute('src');
      video.load();
      resolve(url || '');
    };
    const timerId = setTimeout(() => finish(''), 6000);
    video.onerror = () => finish('');
    video.onloadeddata = () => {
      const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 10;
      const target = Math.min(dur * 0.12, 8);
      if (target <= 0.1) {
        try {
          const w = 240;
          const h = Math.max(90, Math.round(w * (video.videoHeight || 9) / (video.videoWidth || 16)));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          canvas.getContext('2d').drawImage(video, 0, 0, w, h);
          return finish(canvas.toDataURL('image/jpeg', 0.78));
        } catch {
          return finish('');
        }
      }
      video.currentTime = target;
    };
    video.onseeked = () => {
      try {
        const w = 240;
        const h = Math.max(90, Math.round(w * (video.videoHeight || 9) / (video.videoWidth || 16)));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(video, 0, 0, w, h);
        finish(canvas.toDataURL('image/jpeg', 0.78));
      } catch {
        finish('');
      }
    };
    video.src = item.url || localSource(item.id);
  });
}

async function pumpThumbQueue() {
  if (thumbRunning) return;
  thumbRunning = true;
  try {
    while (thumbQueue.length) {
      const id = thumbQueue.shift();
      thumbPending.delete(id);
      if (art.has(id) || thumbFailed.has(id)) continue;
      const item = items.get(id);
      if (!item || item.youtube || item.missing) continue;
      try {
        if (isVideoItem(item)) {
          const dataUrl = await captureVideoThumb(item);
          if (dataUrl) {
            art.set(id, dataUrl);
            applyThumbToDom(id, dataUrl);
          } else {
            thumbFailed.add(id);
          }
        } else {
          await inspectItem(item, true);
          if (art.has(id)) applyThumbToDom(id, art.get(id));
          else thumbFailed.add(id);
        }
      } catch {
        thumbFailed.add(id);
      }
      await new Promise(r => setTimeout(r, 35));
    }
  } finally {
    thumbRunning = false;
  }
}

function createThumbBox(item) {
  const box = document.createElement('span');
  box.className = 'media-thumb-box';
  box.dataset.thumbId = item.id;
  box.setAttribute('aria-hidden', 'true');
  box.textContent = isVideoItem(item) ? '🎬' : '🎵';
  if (art.has(item.id)) {
    const img = document.createElement('img');
    img.src = art.get(item.id);
    img.alt = '';
    box.append(img);
  } else if (!item.youtube && !item.missing && !thumbPending.has(item.id) && !thumbFailed.has(item.id) && thumbQueue.length < 160) {
    thumbPending.add(item.id);
    thumbQueue.push(item.id);
    pumpThumbQueue();
  }
  return box;
}

function formatItemMeta(item, infoMode = 'detailed') {
  if (!item) return '';
  const meta = state?.metadata?.[item.id];
  const durText = Number.isFinite(meta?.duration) && meta.duration > 0 ? clock(meta.duration) : '';
  if (infoMode === 'simple') return durText;
  const parts = [];
  if (durText) parts.push(durText);
  if (meta?.artist) parts.push(meta.artist);
  if (meta?.album) parts.push(meta.album);
  const ext = (item.ext || (item.name || '').split('.').pop() || '').toUpperCase();
  if (ext && ext.length <= 5) parts.push(ext);
  const plays = state?.playCounts?.[item.id] || 0;
  if (plays > 0) parts.push(tr('{count}回再生', '{count} plays', { count: plays }));
  if (item.sourceType === 'dlna' || item.sourceType === 'smb') parts.push(item.sourceType.toUpperCase());
  return parts.join(' · ');
}

function applyMetaToDom(id) {
  const item = items.get(id);
  if (!item) return;
  for (const el of document.querySelectorAll(`.item-meta-line[data-meta-id="${CSS.escape(id)}"]`)) {
    el.textContent = formatItemMeta(item, el.dataset.infoMode || 'detailed');
  }
}

function row(target,label,action,controls = [],item = null,infoMode = 'detailed') {
  const li = document.createElement('li');
  if (item) li.append(createThumbBox(item));
  const btn = button(item ? '' : label, action, 'item-name');
  if (item) {
    const titleSpan = document.createElement('span');
    titleSpan.className = 'item-title';
    titleSpan.textContent = label;
    const metaSpan = document.createElement('span');
    metaSpan.className = 'item-meta-line';
    metaSpan.dataset.metaId = item.id;
    metaSpan.dataset.infoMode = infoMode;
    metaSpan.textContent = formatItemMeta(item, infoMode);
    btn.append(titleSpan, metaSpan);
  }
  li.append(btn);
  if (controls.length) {
    const actionsRow = document.createElement('span');
    actionsRow.className = 'item-actions-row';
    actionsRow.append(...controls);
    li.append(actionsRow);
  }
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
  $('modal').classList.remove('settings-modal');
  $('dialogForm').querySelector('.settings-hint')?.remove();
  $('dialogTitle').textContent = title;
  $('dialogFields').replaceChildren(...children);
  $('modal').returnValue = '';
  return new Promise(resolve => {
    $('modal').addEventListener('close',() => {
      $('modal').classList.remove('settings-modal');
      $('dialogForm').querySelector('.settings-hint')?.remove();
      resolve($('modal').returnValue === 'ok');
    },{once:true});
    $('modal').showModal();
    $('dialogFields').querySelector('input,select')?.focus();
  });
}
async function named(title,label) {
  const input = textInput();
  input.required = true;
  return await modal(title,labelled(label,input)) ? input.value.trim() : '';
}
async function chooseResumePosition(item, savedPosition) {
  const cancelBtn = $('dialogForm').querySelector('button[value=cancel]');
  const okBtn = $('dialogForm').querySelector('button[value=ok]');
  const prevCancel = cancelBtn.textContent, prevOk = okBtn.textContent;
  cancelBtn.textContent = tr('はじめから再生','Play from beginning');
  okBtn.textContent = tr('続きから再生','Resume');
  try {
    const resume = await modal(
      tr('前回の続きから再生しますか？','Resume playback?'),
      element('p',itemName(item.id)),
      element('p',tr('前回の停止位置: {time}','Last stopped at: {time}',{time:clock(savedPosition)}),'hint')
    );
    return resume ? savedPosition : 0;
  } finally {
    cancelBtn.textContent = prevCancel;
    okBtn.textContent = prevOk;
  }
}
function localSource(id) { return config.url + '/desktop/' + id + '?key=' + config.key; }
function useControls(saved) {
  const values = {...saved};
  if (Number(values.tuning) === 21.31) values.tuning = 15.641287;
  if (Object.hasOwn(values,'ambience')) {
    for (const name of ambienceModes) {
      const id = name+'Volume';
      values[id] ??= values.ambience === name ? values.ambienceVolume ?? .45 : 0;
    }
  }
  if (Object.hasOwn(values,'tone')) values.toneVolume ??= values.tone ? 1 : 0;
  for (const id of fields) if (Object.hasOwn(values,id)) write(id,values[id]);
  for (const [id] of customBreathingFields) write(id, breathingSeconds(id));
  syncCustomBreathing();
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
function currentWorkoutPlan() { return workoutPlans[value('workoutPreset')] || workoutPlans.core; }
let workoutGuide;
function movementGuide() {
  return workoutGuide ||= createWorkoutGuide($('workoutGuide'),tr);
}
function ensureWorkoutControls() {
  const card = $('workout')?.querySelector('.workout-card');
  if (!card) return;
  let presets = card.querySelector('.workout-presets');
  if (!presets) {
    presets = element('div',null,'workout-presets');
    card.querySelector('.workout-stage')?.before(presets);
  }
  const addSelect = (id,labelText,options) => {
    if ($(id)) return;
    const label = element('label');
    label.append(document.createTextNode(labelText));
    const select = element('select');
    select.id = id;
    options.forEach(([valueText,text]) => select.add(new Option(text,valueText)));
    label.append(select);
    presets.append(label);
  };
  addSelect('workoutPreset',tr('目的','Goal'),[
    ['core',tr('体幹を作る','Core stability')],['posture',tr('姿勢・肩まわり','Posture and mobility')],
    ['lower',tr('下半身','Lower body')],['full',tr('全身','Full body')],['quick',tr('5分リセット','Quick five-minute reset')]
  ]);
  addSelect('workoutVoiceLevel',tr('音声ガイド','Voice guidance'),[
    ['detailed',tr('詳細','Detailed')],['standard',tr('標準','Standard')],['minimal',tr('最小限','Minimal')]
  ]);
}
function workoutPlanTitle(plan) { return tr(plan.name, plan.nameEn || plan.name); }
function workoutEntryTitle(entry) { return tr(entry[0], entry[3] || entry[0]); }
function workoutEntryInstruction(entry) { return tr(entry[2], entry[4] || entry[2]); }
function workoutPhaseLabel(entry) {
  if (entry[0] === '休憩') return tr('休憩','Rest');
  if (entry[0] === 'ストレッチ') return tr('整理・ストレッチ','Cool down');
  return tr('運動中','Exercise');
}
function workoutStartPrompt(entry, level = value('workoutVoiceLevel')) {
  const name = workoutEntryTitle(entry);
  if (level === 'minimal') return tr('{name}を開始します。','Start {name}.',{name});
  return tr('{name}を開始します。{instruction}','Start {name}. {instruction}',{name,instruction:workoutEntryInstruction(entry)});
}
function workoutMessage(text, detailed = false) {
  if (!value('workoutVoiceEnabled')) return Promise.resolve({ok:false,mode:'disabled'});
  const level = value('workoutVoiceLevel');
  if (level === 'minimal' && detailed) return Promise.resolve({ok:false,mode:'disabled'});
  return speakGuidance(text,{cache:true});
}
function prepareWorkoutCache(plan) {
  showWorkoutCacheProgress();
  if (!api.ttsCachePrepare || !value('workoutVoiceEnabled')) return;
  api.ttsCacheProgress?.().then(showWorkoutCacheProgress).catch(() => {});
  const selected = state?.integrations?.tts || {};
  if (!selected.provider || selected.provider === 'native') return;
  const level = value('workoutVoiceLevel') || 'detailed';
  const texts = plan.entries.map(entry => workoutStartPrompt(entry, level));
  const key = JSON.stringify([selected.provider,selected.modelPath,selected.executable,selected.style,selected.voiceGender,state?.language,level,plan.name,texts]);
  if (key === workoutCacheKey) return;
  workoutCacheKey = key;
  showWorkoutCacheProgress({state:'started',completed:0,total:texts.length});
  api.ttsCachePrepare(texts,state?.language === 'ja' ? 'ja' : 'en').catch(() => {
    if (workoutCacheKey === key) workoutCacheKey = '';
  });
}
function workoutVoiceTexts() {
  return [...new Set(Object.values(workoutPlans).flatMap(plan => plan.entries.map(entry => workoutStartPrompt(entry, 'detailed'))))];
}
function renderWorkout() {
  ensureWorkoutControls();
  const plan = workoutSession?.plan || currentWorkoutPlan();
  const active = workoutSession;
  prepareWorkoutCache(plan);
  $('workoutPreset').disabled = Boolean(active);
  $('workoutSummary').textContent = workoutPlanTitle(plan) + ' · ' + plan.entries.length + tr('種目',' exercises');
  $('workoutPlan').replaceChildren(...plan.entries.map((entry,index) => {
    const li = element('li',null,index === active?.index ? 'active' : '');
    const title = workoutEntryTitle(entry);
    li.append(element('span',String(index+1).padStart(2,'0')),element('strong',title),element('small',entry[1]+tr('秒','s')));
    if (movementGuide().supports(entry[0])) {
      const preview = button(tr('動作を見る','View movement'),() => movementGuide().show(entry[0],false,title));
      preview.disabled = Boolean(active);
      li.append(preview);
    }
    return li;
  }));
  $('workoutStart').hidden = Boolean(active);
  $('workoutPause').hidden = !active;
  $('workoutSkip').hidden = !active;
  $('workoutEnd').hidden = !active;
  $('workoutPause').textContent = active?.pausedAt && !active?.announcing ? tr('再開','Resume') : tr('一時停止','Pause');
  const activeEntry = active ? plan.entries[active.index] : null;
  movementGuide().show(activeEntry ? activeEntry[0] : undefined,Boolean(active?.pausedAt || active?.announcing),activeEntry ? workoutEntryTitle(activeEntry) : '');
  if (active?.announcing && activeEntry) {
    $('workoutPhase').textContent = tr('音声を準備中','Preparing voice guidance');
    $('workoutExercise').textContent = workoutEntryTitle(activeEntry);
    $('workoutInstruction').textContent = tr('音声の再生が始まってからカウントします。','The timer starts when the voice begins playing.');
    $('workoutTime').value = clock(activeEntry[1]);
    $('workoutProgress').value = 0;
  } else if (active?.pausedAt && activeEntry) {
    const rem = Math.max(0,(active.end - active.pausedAt)/1000);
    $('workoutPhase').textContent = tr('一時停止中','Paused');
    $('workoutExercise').textContent = workoutEntryTitle(activeEntry);
    $('workoutInstruction').textContent = workoutEntryInstruction(activeEntry);
    $('workoutTime').value = clock(rem);
    $('workoutProgress').value = Math.min(1,Math.max(0,1 - rem / activeEntry[1]));
  } else if (!active) {
    $('workoutPhase').textContent = tr('準備完了','Ready');
    $('workoutExercise').textContent = workoutPlanTitle(plan);
    $('workoutInstruction').textContent = tr('開始すると、動作・呼吸・フォームを音声で案内します。','Start to hear guidance for movement, breathing and form.');
    $('workoutTime').value = '00:00';
    $('workoutProgress').value = 0;
  }
}
function beginWorkoutEntry() {
  const currentWorkout = workoutSession;
  if (!currentWorkout || currentWorkout.announcing) return;
  const entry = currentWorkout.plan.entries[currentWorkout.index];
  currentWorkout.announcing = true;
  currentWorkout.pausedAt = Date.now();
  currentWorkout.start = 0;
  currentWorkout.end = 0;
  currentWorkout.phaseStarted = true;
  currentWorkout.tenSecAnnounced = false;
  renderWorkout();
  publishHostState(true);
  workoutMessage(workoutStartPrompt(entry),false).finally(() => {
    if (workoutSession !== currentWorkout || !currentWorkout.announcing) return;
    currentWorkout.announcing = false;
    currentWorkout.pausedAt = 0;
    currentWorkout.start = Date.now();
    currentWorkout.end = currentWorkout.start + entry[1]*1000;
    renderWorkout();
    pollTimers();
    publishHostState(true);
  });
}
function endWorkout(completed = false) {
  if (!workoutSession) return;
  const ending = workoutSession;
  workoutSession = undefined;
  cancelGuideAudio();
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  renderWorkout();
  $('workoutStatus').textContent = completed ? tr('完了しました。よく頑張りました。','Workout complete. Great work.') : tr('セッションを終了しました。','Workout ended.');
  if (completed && value('workoutVoiceEnabled')) {
    const endText = value('workoutVoiceLevel') === 'minimal'
      ? tr('筋トレ終了です。','Workout complete.')
      : tr('筋トレ終了です。お疲れさまでした。','Workout complete. Great work.');
    workoutMessage(endText,false);
  }
  state.workoutHistory ||= [];
  state.workoutHistory.unshift({name:ending.plan.name,at:Date.now(),completed});
  state.workoutHistory = state.workoutHistory.slice(0,20);
  if (!timer && !session) api.awake(false);
  publishHostState(true);
  save();
}
async function startWorkout() {
  if (workoutSession || session || workoutStarting) return;
  workoutStarting = true;
  prepareGuideAudio();
  try {
    if (!await awakeAudio()) return;
  } finally {
    workoutStarting = false;
  }
  if (workoutSession || session) return;
  const plan = currentWorkoutPlan();
  workoutSession = {plan,index:0,start:0,end:0,pausedAt:Date.now(),phaseStarted:false,announcing:false,tenSecAnnounced:false};
  $('workoutStatus').textContent = '';
  api.awake(true);
  renderWorkout();
  beginWorkoutEntry();
  pollTimers();
  publishHostState(true);
  save();
}
function pauseWorkout() {
  if (!workoutSession) return;
  if (workoutSession.announcing) {
    const now = Date.now();
    const entry = workoutSession.plan.entries[workoutSession.index];
    workoutSession.announcing = false;
    cancelGuideAudio();
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    workoutSession.start = now;
    workoutSession.end = now + entry[1]*1000;
    workoutSession.pausedAt = now;
    renderWorkout();
    pollTimers();
    publishHostState(true);
    return;
  }
  if (workoutSession.pausedAt) {
    const shift = Date.now()-workoutSession.pausedAt;
    workoutSession.end += shift;
    workoutSession.pausedAt = 0;
    workoutMessage(tr('再開します。','Resuming.'),true);
  } else {
    workoutSession.pausedAt = Date.now();
    cancelGuideAudio();
    if ('speechSynthesis' in window) speechSynthesis.cancel();
  }
  renderWorkout();
  pollTimers();
  publishHostState(true);
}
function skipWorkout() {
  if (!workoutSession) return;
  if (workoutSession.announcing) {
    workoutSession.announcing = false;
    cancelGuideAudio();
    if ('speechSynthesis' in window) speechSynthesis.cancel();
  }
  const plan = workoutSession.plan;
  workoutSession.index++;
  if (workoutSession.index >= plan.entries.length) return endWorkout(true);
  workoutSession.start = 0;
  workoutSession.end = 0;
  workoutSession.pausedAt = Date.now();
  workoutSession.phaseStarted = false;
  workoutSession.tenSecAnnounced = false;
  renderWorkout();
  beginWorkoutEntry();
  pollTimers();
  publishHostState(true);
}
function pollWorkout() {
  const currentWorkout = workoutSession;
  if (!currentWorkout || currentWorkout.pausedAt || currentWorkout.announcing) return;
  const now = Date.now();
  const entry = currentWorkout.plan.entries[currentWorkout.index];
  const remaining = Math.max(0,(currentWorkout.end-now)/1000);
  const duration = entry[1];
  $('workoutPhase').textContent = workoutPhaseLabel(entry);
  $('workoutExercise').textContent = workoutEntryTitle(entry);
  $('workoutInstruction').textContent = workoutEntryInstruction(entry);
  $('workoutTime').value = clock(remaining);
  $('workoutProgress').value = Math.min(1,Math.max(0,1-remaining/duration));
  if (value('workoutVoiceEnabled') && value('workoutVoiceLevel') !== 'minimal' && duration >= 20 && !currentWorkout.tenSecAnnounced && remaining <= 10.6 && remaining > 3) {
    currentWorkout.tenSecAnnounced = true;
    const cueText = value('workoutVoiceLevel') === 'detailed'
      ? tr('あと10秒です。フォームを保ちます。','10 seconds left. Keep your form.')
      : tr('あと10秒です。','10 seconds left.');
    workoutCountdownMessage(cueText);
  }
  if (now >= currentWorkout.end) skipWorkout();
}
function renderMode() {
  const autoMode = isAutoMediaMode();
  const simple = state.complexity === 'simple';
  const drawer = autoMode ? !mini : (!simple && !mini && state.drawerOpen);
  const drawerFull = autoMode
    ? (drawer && (!current || Boolean(state.drawerFull)))
    : (drawer && Boolean(state.drawerFull));
  document.body.classList.toggle('auto-media-mode',autoMode);
  document.body.classList.toggle('simple',simple);
  document.body.classList.toggle('drawer-full',drawerFull);
  document.body.classList.toggle('advanced-controls',state.complexity === 'advanced');
  const sleepHost = $(state.complexity === 'advanced' ? 'sleepPopover' : 'sleepHome');
  if ($('sleepControls').parentElement !== sleepHost) sleepHost.append($('sleepControls'));
  if (state.complexity !== 'advanced' && $('sleepPopover').matches(':popover-open')) $('sleepPopover').hidePopover();
  document.body.classList.toggle('mini',mini);
  $('simpleExit').hidden = !simple || mini;
  $('mini').setAttribute('aria-pressed',mini);
  $('details').setAttribute('aria-pressed',drawer && state.tab === 'audio');
  $('details').setAttribute('aria-label',mini ? tr('通常表示','Full player') : tr('音響・調律','Sound and tuning'));
  $('details').dataset.tooltip = $('details').getAttribute('aria-label');
  $('details').removeAttribute('title');
  $('sidebar').hidden = !drawer;
  if ($('drawerResizer')) $('drawerResizer').hidden = !drawer || drawerFull;
  if (!drawerFull && state.drawerWidth >= 260 && state.drawerWidth <= 640) {
    document.body.style.setProperty('--drawer-width',Math.round(state.drawerWidth)+'px');
  } else {
    document.body.style.removeProperty('--drawer-width');
  }
  $('drawerToggle').setAttribute('aria-expanded',drawer);
  $('drawerToggle').classList.toggle('is-drawer-full',drawerFull);
  $('drawerToggle').dataset.tooltip = !drawer
    ? tr('右パネル: 非表示（クリックで開く）','Side panel: Hidden (click to open)')
    : drawerFull
      ? tr('右パネル: 画面いっぱい（クリックで閉じる）','Side panel: Full width (click to close)')
      : tr('右パネル: 通常表示（クリックで画面いっぱい）','Side panel: Open (click for full width)');
  $('queueView').value = state.queueView;
  $('quickLanguage').value = state.language;
  renderFullscreen(fullScreen);
  const isVisible = purpose => state.modeVisibility?.[purpose] !== false;
  $('modes').hidden = autoMode;
  if ($('autoHeaderTools')) $('autoHeaderTools').hidden = !autoMode;
  document.querySelectorAll('[data-purpose]').forEach(button => {
    const visible = !autoMode && isVisible(button.dataset.purpose);
    button.hidden = !visible;
    button.setAttribute('aria-hidden',String(!visible));
  });
  if (autoMode) {
    if (!['queue','ai','audio'].includes(state.tab)) state.tab = 'queue';
    if (!['video','music'].includes(state.purpose)) state.purpose = current ? autoPurposeForItem(current) : 'video';
  } else if (!isVisible(state.purpose)) {
    state.purpose = purposes.find(isVisible) || 'video';
  }
  $('autoMediaTab')?.setAttribute('aria-pressed',String(drawer && state.tab === 'queue'));
  $('autoAiTab')?.setAttribute('aria-pressed',String(drawer && state.tab === 'ai'));
  $('autoAudioTab')?.setAttribute('aria-pressed',String(drawer && state.tab === 'audio'));
  document.querySelectorAll('#tabs [data-tab]').forEach(btn => {
    const hideTab = autoMode && btn.dataset.tab !== 'queue';
    btn.hidden = hideTab;
    btn.setAttribute('aria-hidden',String(hideTab));
  });
  for (const purpose of purposes) $(purpose === 'video' ? 'stage' : purpose).hidden = state.purpose !== purpose;
  for (const name of drawerPages) $(name).hidden = state.tab !== name;
  for (const name of queueViews) $(name === 'queue' ? 'queuePage' : name === 'library' ? 'libraryPage' : name).hidden = state.queueView !== name;
  document.querySelectorAll('[data-media-view]').forEach(button => button.setAttribute('aria-pressed',String(button.dataset.mediaView === state.queueView)));
  $('queueCount').hidden = state.queueView !== 'queue';
  const viewHelp = {
    library:tr('登録した曲の一覧です。「末尾へ追加」で再生中の曲を変えずに追加できます。','Your registered media. Add to end keeps the current track playing.'),
    queue:tr('これから再生する順番です。ここから外してもライブラリや保存済みプレイリストには残ります。','Playback order. Removing an entry keeps it in your library and saved playlists.'),
    lists:tr('保存した曲順です。末尾への追加、またはキューを置き換えて再生できます。','Saved track orders. Append them or replace the queue and play.'),
    history:tr('以前に再生した曲です。曲名を押すと再生します。','Previously played tracks. Select a title to play.')
  };
  $('mediaViewHelp').textContent = viewHelp[state.queueView];
  for (const [key,selected] of [['purpose',state.purpose],['mode',state.complexity],['tab',state.tab]]) {
    document.querySelectorAll('[data-'+key+']').forEach(el => el.setAttribute('aria-current',el.dataset[key] === selected));
  }
  if (state.purpose === 'music') syncLibraryFiles().catch(() => {});
  if (state.purpose === 'workout') renderWorkout();
  if (typeof syncVisualizerVisibility === 'function' && state?.purpose) syncVisualizerVisibility();
}
function language() {
  translatePage(state.language);
  renderTheme();
  renderMode();
  soundPanel?.relabel();
  syncMixer();
  renderRelaxScenes();
  renderRampingPresets();
  renderRampingUI();
  renderWorkout();
  workoutGuide?.relabel?.();
  showAIProvider();
  refreshArt();
  renderDraft();
  renderLists();
  trackControls();
  pollTimers();
  renderMeditationStats();
  renderVisualizerStyleOptions();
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
let preShuffleQueue = null;
function shuffleQueue() {
  const next = !state.shuffle;
  state.shuffle = next;
  if (next) {
    preShuffleQueue = [...state.queue];
    const slots = state.queue.map((_,index) => index).filter(index => index !== state.index);
    for (let i=slots.length-1;i>0;i--) {
      const a = slots[i], b = slots[Math.floor(Math.random()*(i+1))];
      [state.queue[a],state.queue[b]] = [state.queue[b],state.queue[a]];
    }
  } else if (Array.isArray(preShuffleQueue)) {
    const currentId = state.index >= 0 ? state.queue[state.index] : null;
    const remaining = new Set(state.queue);
    const restored = preShuffleQueue.filter(id => remaining.delete(id));
    restored.push(...remaining);
    state.queue = restored;
    if (currentId !== null) state.index = state.queue.indexOf(currentId);
    preShuffleQueue = null;
  }
  gapless?.schedule();
  renderLists();
  updateTime();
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
function isFavorite(id) { return Boolean(state?.favorites?.includes(id)); }
function syncFavoriteButton() {
  const btn = $('favoriteCurrent');
  if (!btn) return;
  const fav = current ? isFavorite(current.id) : false;
  btn.disabled = !current;
  btn.textContent = fav ? '★' : '☆';
  btn.setAttribute('aria-pressed',String(fav));
}
function toggleFavorite(id) {
  if (!id || !state) return;
  state.favorites ||= [];
  const idx = state.favorites.indexOf(id);
  if (idx >= 0) state.favorites.splice(idx,1);
  else state.favorites.push(id);
  syncFavoriteButton();
  renderLists();
  save();
}
function matchesFilter(id, filterText) {
  if (!filterText) return true;
  const meta = state.metadata[id] || {};
  return [itemName(id),meta.artist,meta.album].some(part => part && part.toLowerCase().includes(filterText));
}
function playNext(id, fromIndex) {
  if (!items.has(id)) return;
  if (Number.isInteger(fromIndex)) {
    if (fromIndex === state.index) return;
    move(fromIndex,fromIndex > state.index ? state.index+1 : Math.max(0,state.index));
  } else {
    const at = state.index >= 0 ? state.index+1 : state.queue.length;
    state.queue.splice(at,0,id);
    if (state.index < 0) select(0);
    else { gapless?.schedule(); renderLists(); save(); }
  }
  status(tr('次に再生: ','Up next: ')+itemName(id));
}
async function addIdsToPlaylist(ids) {
  const unique = [...new Set((ids || []).filter(id => items.has(id)))];
  if (!unique.length) return;
  const wrap = element('div',null,'settings-pane');
  const select = document.createElement('select');
  select.append(option(tr('新しいプレイリストを作成…','Create new playlist…'),'__new__'));
  (state.lists || []).forEach((list,idx) => select.append(option(`${list.name} (${list.ids.length})`,String(idx))));
  if (state.lists?.length) select.value = '0';
  const nameInput = textInput('text','');
  nameInput.placeholder = tr('新しいプレイリスト名','New playlist name');
  const nameField = labelled(tr('新しいプレイリスト名','New playlist name'),nameInput);
  const syncVisibility = () => {
    const isNew = select.value === '__new__';
    nameField.hidden = !isNew;
    nameInput.required = isNew;
  };
  select.onchange = syncVisibility;
  syncVisibility();
  wrap.append(labelled(tr('追加先のプレイリスト','Target playlist'),select),nameField);
  if (!await modal(tr('プレイリストへ追加（{count}曲）','Add to playlist ({count} tracks)',{count:unique.length}),wrap)) return;
  if (select.value === '__new__') {
    const name = nameInput.value.trim();
    if (!name) return;
    state.lists.push({name,ids:unique});
    editingPlaylistIndex = state.lists.length - 1;
    status(tr('プレイリスト「{name}」を作成して追加しました。','Created playlist "{name}" and added tracks.',{name}));
  } else {
    const list = state.lists[Number(select.value)];
    if (!list) return;
    list.ids = [...list.ids,...unique];
    status(tr('「{name}」に{count}曲を追加しました。','Added {count} tracks to "{name}".',{name:list.name,count:unique.length}));
  }
  save();
  renderLists();
}
async function relocateLibraryItem(id) {
  if (!api.relocateFile) return;
  try {
    const updated = await api.relocateFile(id);
    if (!updated) return;
    items.set(updated.id,updated);
    trackInfo.delete(updated.id);
    renderLists();
    inspectItem(updated,true).catch(() => {});
    status(tr('ファイルを再リンクしました: ','Relocated file: ') + updated.name);
  } catch (error) {
    status(error.message);
  }
}
function renderPlaylistEditor() {
  const host = $('playlistEditor');
  if (!host) return;
  const list = state.lists?.[editingPlaylistIndex];
  if (!list) {
    editingPlaylistIndex = -1;
    host.hidden = true;
    host.replaceChildren();
    return;
  }
  host.hidden = false;
  host.replaceChildren();
  const totalSec = list.ids.reduce((sum,id) => sum + (Number(state.metadata[id]?.duration) || 0),0);
  const head = element('div',null,'playlist-editor-head');
  const titleWrap = document.createElement('div');
  titleWrap.append(
    element('strong',list.name),
    element('div',tr('{count}曲','{count} tracks',{count:list.ids.length}) + (totalSec > 0 ? ' · ' + clock(totalSec) : ''),'playlist-editor-meta')
  );
  const actions = element('div',null,'playlist-editor-actions');
  actions.append(
    button(tr('名前変更','Rename'),async () => {
      const input = textInput('text',list.name);
      input.required = true;
      if (await modal(tr('プレイリスト名を変更','Rename playlist'),labelled(tr('名前','Name'),input)) && input.value.trim()) {
        list.name = input.value.trim(); save(); renderLists();
      }
    }),
    ...(current?.id && items.has(current.id) ? [button(tr('+ 再生中を追加','+ Add current'),() => {
      list.ids.push(current.id); save(); renderLists();
    })] : []),
    button(tr('閉じる','Close'),() => { editingPlaylistIndex = -1; renderPlaylistEditor(); })
  );
  head.append(titleWrap,actions);
  const ul = element('ul',null,'items');
  let dragIdx;
  const moveEntry = (from,to) => {
    if (to < 0 || to >= list.ids.length || from === to) return;
    const [entry] = list.ids.splice(from,1);
    list.ids.splice(to,0,entry);
    save(); renderLists();
  };
  list.ids.forEach((id,idx) => {
    const li = row(ul,`${idx+1}. ${itemName(id)}`,() => {
      const playable = list.ids.map(itemId => items.get(itemId)).filter(Boolean);
      const startPos = playable.findIndex(item => item.id === id);
      if (playable.length) {
        state.queue = playable.map(item => item.id);
        state.index = -1;
        select(Math.max(0,startPos));
      }
    },[
      button('↑',() => moveEntry(idx,idx-1)),
      button('↓',() => moveEntry(idx,idx+1)),
      button('×',() => { list.ids.splice(idx,1); save(); renderLists(); })
    ]);
    li.draggable = true;
    li.ondragstart = event => { dragIdx = idx; event.dataTransfer.setData('text/plain',String(idx)); };
    li.ondragend = () => { dragIdx = undefined; };
    li.ondragover = event => event.preventDefault();
    li.ondrop = event => { if (dragIdx !== undefined) { event.preventDefault(); moveEntry(dragIdx,idx); } };
  });
  if (!list.ids.length) ul.append(element('li',tr('このプレイリストには曲がありません。','This playlist has no tracks.'),'empty-list'));
  host.append(head,ul);
}
function updateLibraryBulkBar() {
  for (const id of [...selectedLibraryIds]) if (!items.has(id)) selectedLibraryIds.delete(id);
  const bar = $('libraryBulkBar');
  if (!bar) return;
  const count = selectedLibraryIds.size;
  bar.hidden = count === 0;
  if ($('libraryBulkCount')) $('libraryBulkCount').textContent = tr('{count}件を選択中','{count} selected',{count});
}
function renderLists() {
  $('queueCount').value = tr('{count}項目','{count} items',{count:state.queue.length});
  const shuffleDisabled = state.queue.length-(state.index >= 0 ? 1 : 0) < 2;
  $('shuffleQueue').disabled = shuffleDisabled;
  if ($('footerShuffle')) $('footerShuffle').disabled = shuffleDisabled;
  $('clearQueue').disabled = $('listSave').disabled = !state.queue.length;
  $('clearHistory').disabled = !state.history.length;
  for (const id of ['queueItems','listItems','historyItems','library','noteItems','smartLists']) $(id).replaceChildren();
  const favIds = (state.favorites || []).filter(id => items.has(id));
  if (favIds.length) $('smartLists').append(button(tr('★ お気に入り','★ Favorites')+` (${favIds.length})`,() => loadList(favIds)));
  const topIds = Object.entries(state.playCounts || {}).filter(([id,count]) => count > 0 && items.has(id)).sort((a,b) => b[1]-a[1]).slice(0,25).map(([id]) => id);
  if (topIds.length) $('smartLists').append(button(tr('よく再生する曲','Most played')+` (${topIds.length})`,() => loadList(topIds)));
  const queueMode = state.queueViewMode || 'list';
  const queueSize = state.queueThumbSize || 'medium';
  const libMode = state.libraryView || 'list';
  const libSize = state.libraryThumbSize || 'medium';
  for (const [el, mode, size] of [
    [$('queueItems'), queueMode, queueSize],
    [$('historyItems'), queueMode, queueSize],
    [$('library'), libMode, libSize]
  ]) {
    if (!el) continue;
    el.classList.remove('view-list','view-grid','view-compact','thumb-small','thumb-medium','thumb-large');
    el.classList.add('view-' + mode, 'thumb-' + size);
  }
  if ($('librarySortDir')) $('librarySortDir').textContent = state.librarySortDir === 'desc' ? '↓' : '↑';
  const queueFilter = value('queueFilter').trim().toLowerCase();
  state.queue.forEach((id,index) => {
    if (!matchesFilter(id,queueFilter)) return;
    const controls = [
      ...(index !== state.index && state.index >= 0 ? [controlHint(button('⤵',() => playNext(id,index)),'次に再生','Play next')] : []),
      button('↑',() => move(index,index-1)),button('↓',() => move(index,index+1)),button('×',() => remove(index))
    ];
    const li = row($('queueItems'),itemName(id),() => select(index),controls,items.get(id) || null,state.queueInfoMode || 'detailed');
    li.firstElementChild.setAttribute('aria-current',index === state.index);
    li.draggable = !queueFilter;
    li.ondragstart = event => { draggedIndex = index; event.dataTransfer.setData('text/plain',String(index)); };
    li.ondragend = () => { draggedIndex = undefined; };
    li.ondragover = event => event.preventDefault();
    li.ondrop = event => { if (draggedIndex !== undefined) { event.preventDefault(); move(draggedIndex,index); } };
    li.oncontextmenu = event => {
      event.preventDefault();
      openContextMenu([
        {label:tr('再生','Play'),action:() => select(index)},
        ...(index !== state.index && state.index >= 0 ? [{label:tr('次に再生','Play next'),action:() => playNext(id,index)}] : []),
        {label:tr('プレイリストへ追加…','Add to playlist…'),action:() => addIdsToPlaylist([id])},
        {separator:true},
        {label:tr('キューから削除','Remove from queue'),danger:true,action:() => remove(index)}
      ],event,li);
    };
  });
  state.lists.forEach((list,index) => row($('listItems'),list.name+' ('+list.ids.length+')',() => {
    editingPlaylistIndex = editingPlaylistIndex === index ? -1 : index;
    renderPlaylistEditor();
  },[
    button(editingPlaylistIndex === index ? tr('編集中','Editing') : tr('編集','Edit'),() => {
      editingPlaylistIndex = editingPlaylistIndex === index ? -1 : index;
      renderPlaylistEditor();
    }),
    button(tr('末尾へ追加','Add to end'),() => appendToQueue(list.ids)),
    button(tr('置き換えて再生','Replace queue and play'),() => {
      if (!state.queue.length || confirm(tr('現在の再生キューをこのプレイリストで置き換えて再生しますか？','Replace the current queue with this playlist and play?'))) loadList(list.ids);
    }),
    button(tr('候補として開く','Open as draft'),() => { loadDraft(list.ids); state.tab = 'ai'; state.drawerOpen = true; renderMode(); save(); }),
    controlHint(button('⬇',() => exportM3u(list)),'M3U8書き出し','Export M3U8'),
    button('×',() => { if (confirm(tr('プレイリストを削除しますか？','Delete this playlist?'))) { state.lists.splice(index,1); if (editingPlaylistIndex === index) editingPlaylistIndex = -1; else if (editingPlaylistIndex > index) editingPlaylistIndex--; save(); renderLists(); } })
  ]));
  renderPlaylistEditor();
  state.history.forEach(id => row($('historyItems'),itemName(id),() => enqueue([items.get(id)],true),[],items.get(id) || null,state.queueInfoMode || 'detailed'));
  const group = value('group');
  const sortMode = $('librarySort') ? value('librarySort') : 'name';
  const sortDir = state.librarySortDir === 'desc' ? -1 : 1;
  const filterType = $('libraryFilterType') ? value('libraryFilterType') : 'all';
  const libraryFilter = value('libraryFilter').trim().toLowerCase();
  const groupName = id => state.metadata[id]?.[group] || tr('未設定','Unknown');
  const inPlaylists = new Map();
  for (const list of state.lists || []) {
    for (const id of new Set(list.ids || [])) {
      if (!inPlaylists.has(id)) inPlaylists.set(id,[]);
      inPlaylists.get(id).push(list.name);
    }
  }
  const sortCompare = (a,b) => {
    if (group !== 'name') {
      const g = groupName(a.id).localeCompare(groupName(b.id));
      if (g !== 0) return g;
    }
    let cmp = 0;
    if (sortMode === 'added') cmp = (b.addedAt || 0) - (a.addedAt || 0);
    else if (sortMode === 'plays') cmp = (state.playCounts?.[b.id] || 0) - (state.playCounts?.[a.id] || 0);
    else if (sortMode === 'duration') cmp = (state.metadata[b.id]?.duration || 0) - (state.metadata[a.id]?.duration || 0);
    else if (sortMode === 'favorite') cmp = Number(isFavorite(b.id)) - Number(isFavorite(a.id));
    else if (sortMode === 'ext') cmp = (a.ext || '').localeCompare(b.ext || '');
    else cmp = itemName(a.id).localeCompare(itemName(b.id));
    if (cmp === 0) cmp = itemName(a.id).localeCompare(itemName(b.id));
    return cmp * sortDir;
  };
  const matchesType = item => {
    if (filterType === 'video') return isVideoItem(item);
    if (filterType === 'audio') return !isVideoItem(item);
    if (filterType === 'favorites') return isFavorite(item.id);
    if (filterType === 'unlisted') return !inPlaylists.has(item.id);
    if (filterType === 'missing') return Boolean(item.missing);
    return true;
  };
  const catalog = [...items.values()].filter(item => !item.youtube && matchesType(item) && matchesFilter(item.id,libraryFilter)).sort(sortCompare);
  lastCatalogIds = catalog.map(item => item.id);
  let previous;
  for (const item of catalog) {
    if (group !== 'name' && groupName(item.id) !== previous) {
      previous = groupName(item.id);
      const header = document.createElement('li');
      header.className = 'group';
      header.textContent = previous;
      $('library').append(header);
    }
    const actions = [
      ...(item.missing ? [button(tr('再リンク','Relocate'),() => relocateLibraryItem(item.id))] : [button(tr('末尾へ追加','Add to end'),() => appendToQueue([item.id]))]),
      controlHint(button('+☰',() => addIdsToPlaylist([item.id])),'プレイリストへ追加','Add to playlist'),
      controlHint(button(isFavorite(item.id) ? '★' : '☆',() => toggleFavorite(item.id)),'お気に入り','Favorite'),
      controlHint(button('⤵',() => playNext(item.id)),'次に再生','Play next'),
      controlHint(button('×',() => removeFromLibrary(item.id)),'ライブラリから削除','Remove from library')
    ];
    const li = row($('library'),itemName(item.id),event => {
      if (event?.shiftKey && lastSelectedLibraryId) {
        const a = lastCatalogIds.indexOf(lastSelectedLibraryId), b = lastCatalogIds.indexOf(item.id);
        if (a >= 0 && b >= 0) {
          for (let i = Math.min(a,b); i <= Math.max(a,b); i++) selectedLibraryIds.add(lastCatalogIds[i]);
          renderLists(); return;
        }
      }
      if (event?.metaKey || event?.ctrlKey) {
        if (selectedLibraryIds.has(item.id)) selectedLibraryIds.delete(item.id);
        else selectedLibraryIds.add(item.id);
        lastSelectedLibraryId = item.id;
        renderLists(); return;
      }
      if (item.missing) relocateLibraryItem(item.id);
      else enqueue([item],true);
    },actions,item,state.libraryInfoMode || 'detailed');
    const check = document.createElement('input');
    check.type = 'checkbox';
    check.className = 'library-check';
    check.checked = selectedLibraryIds.has(item.id);
    check.setAttribute('aria-label',tr('選択','Select') + ': ' + itemName(item.id));
    check.onclick = event => {
      event.stopPropagation();
      if (event.shiftKey && lastSelectedLibraryId) {
        const a = lastCatalogIds.indexOf(lastSelectedLibraryId), b = lastCatalogIds.indexOf(item.id);
        if (a >= 0 && b >= 0) {
          for (let i = Math.min(a,b); i <= Math.max(a,b); i++) selectedLibraryIds.add(lastCatalogIds[i]);
          renderLists(); return;
        }
      }
      if (check.checked) selectedLibraryIds.add(item.id);
      else selectedLibraryIds.delete(item.id);
      lastSelectedLibraryId = item.id;
      li.classList.toggle('is-selected',check.checked);
      updateLibraryBulkBar();
    };
    li.classList.toggle('is-selected',check.checked);
    li.prepend(check);
    li.oncontextmenu = event => {
      event.preventDefault();
      const targetIds = selectedLibraryIds.has(item.id) && selectedLibraryIds.size > 1 ? [...selectedLibraryIds] : [item.id];
      openContextMenu([
        ...(!item.missing ? [{label:tr('再生','Play'),action:() => enqueue([item],true)},{label:tr('次に再生','Play next'),action:() => playNext(item.id)},{label:tr('末尾へ追加','Add to end'),action:() => appendToQueue(targetIds)}] : [{label:tr('ファイルを再リンク…','Relocate file…'),action:() => relocateLibraryItem(item.id)}]),
        {label:tr('プレイリストへ追加…','Add to playlist…'),action:() => addIdsToPlaylist(targetIds)},
        {label:isFavorite(item.id) ? tr('お気に入り解除','Remove favorite') : tr('お気に入りに追加','Add to favorites'),action:() => toggleFavorite(item.id)},
        {separator:true},
        {label:targetIds.length > 1 ? tr('選択した{count}件を削除','Remove {count} selected',{count:targetIds.length}) : tr('ライブラリから削除','Remove from library'),danger:true,action:async () => {
          for (const tid of targetIds) await removeFromLibrary(tid);
          selectedLibraryIds.clear();
          updateLibraryBulkBar();
        }}
      ],event,li);
    };
    const listNames = inPlaylists.get(item.id);
    if (listNames?.length || item.missing) {
      const tagRow = element('div',null,'library-playlist-row');
      if (item.missing) tagRow.append(element('span',tr('リンク切れ','Missing'),'library-missing-tag'));
      if (listNames?.length) {
        const label = listNames.length === 1
          ? tr('プレイリスト: {name}','Playlist: {name}',{name:listNames[0]})
          : tr('プレイリスト ({count}): {names}','Playlists ({count}): {names}',{count:listNames.length,names:listNames.join(', ')});
        const tag = element('span',label,'library-playlist-tag');
        tag.title = listNames.join(', ');
        tagRow.append(tag);
      }
      li.querySelector('.item-name').after(tagRow);
    }
  }
  updateLibraryBulkBar();
  state.notes.forEach((note,index) => row($('noteItems'),clock(note.time) + ' · ' + note.text,() => {
    if (current?.id === note.id) seek(note.time);
    else enqueue([items.get(note.id)],true,note.time);
  },[
    controlHint(button('✎',async () => {
      const input = textInput('text',note.text);
      input.required = true;
      if (await modal(tr('メモを編集','Edit note'),labelled(tr('メモ','Note'),input)) && input.value.trim()) {
        note.text = input.value.trim(); save(); renderLists();
      }
    }),'編集','Edit'),
    button('×',() => { state.notes.splice(index,1); save(); renderLists(); })
  ]));
  const empty = {queueItems:tr('ファイルを開くとキューに追加されます。','Open media to add it to the queue.'),
    listItems:tr('保存済みのプレイリストはありません。','No saved playlists.'),
    historyItems:tr('再生履歴はまだありません。','No playback history yet.'),library:tr('ライブラリに曲がありません。','Your library is empty.')};
  for (const [id,label] of Object.entries(empty)) if (!$(id).children.length) $(id).append(element('li',label,'empty-list'));
  const prevPreset = $('presets').value || state.activePreset || '';
  $('presets').replaceChildren(option(tr('設定プリセット','Presets'),''),...Object.keys(state.presets).map(key => option(key,key)));
  if (prevPreset && Object.hasOwn(state.presets, prevPreset)) {
    $('presets').value = prevPreset;
    state.activePreset = prevPreset;
  } else {
    state.activePreset = '';
  }
  if ($('presetOverwrite')) $('presetOverwrite').disabled = !Object.keys(state.presets).length;
  if ($('presetDelete')) $('presetDelete').disabled = !Object.keys(state.presets).length;
  renderMusicBrowser();
}
function renderMusicBrowser() {
  const listEl = $('musicQuickList');
  if (!listEl) return;
  const tab = ['queue','albums','playlists'].includes(state.musicBrowseTab) ? state.musicBrowseTab : 'queue';
  document.querySelectorAll('#musicBrowseTabs [data-music-tab]').forEach(btn => {
    btn.setAttribute('aria-current',String(btn.dataset.musicTab === tab));
  });
  listEl.replaceChildren();
  const makeThumb = (id,fallback) => {
    const box = element('span',null,'music-quick-thumb');
    const cover = art.get(id);
    if (cover) {
      const img = document.createElement('img');
      img.src = cover; img.alt = '';
      box.append(img);
    } else box.textContent = fallback;
    return box;
  };
  const makeEntry = (title,sub,thumb,active,onClick) => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'music-quick-item' + (active ? ' is-active' : '');
    const info = element('span',null,'music-quick-info');
    info.append(element('span',title,'music-quick-title'),element('span',sub,'music-quick-sub'));
    btn.append(thumb,info);
    btn.onclick = onClick;
    li.append(btn);
    listEl.append(li);
  };
  if (tab === 'queue') {
    state.queue.forEach((id,idx) => {
      const meta = state.metadata[id] || {};
      const sub = [meta.artist,meta.duration ? clock(meta.duration) : ''].filter(Boolean).join(' · ') || tr('キュー #{n}','Queue #{n}',{n:idx+1});
      makeEntry(itemName(id),sub,makeThumb(id,idx === state.index ? '▶' : '♫'),idx === state.index,() => select(idx));
    });
    if (!state.queue.length) {
      const li = element('li',null,'music-quick-empty');
      li.append(element('span',tr('再生キューが空です。','Your queue is empty.')),button(tr('ファイルを開く','Open files'),() => $('open').click()));
      listEl.append(li);
    }
  } else if (tab === 'albums') {
    const albums = new Map();
    for (const item of items.values()) {
      if (item.youtube) continue;
      const album = state.metadata[item.id]?.album || tr('アルバム未設定','Unknown album');
      const artist = state.metadata[item.id]?.artist || '';
      if (!albums.has(album)) albums.set(album,{name:album,artist,ids:[]});
      albums.get(album).ids.push(item.id);
    }
    for (const album of [...albums.values()].sort((a,b) => a.name.localeCompare(b.name))) {
      const firstId = album.ids.find(id => art.has(id)) || album.ids[0];
      const sub = [album.artist,tr('{count}曲','{count} tracks',{count:album.ids.length})].filter(Boolean).join(' · ');
      makeEntry(album.name,sub,makeThumb(firstId,'💿'),false,() => {
        const list = album.ids.map(id => items.get(id)).filter(Boolean);
        if (list.length) enqueue(list,true);
      });
    }
    if (!albums.size) {
      const li = element('li',null,'music-quick-empty');
      li.append(element('span',tr('ライブラリに曲がありません。','Your library is empty.')),button(tr('ファイルを開く','Open files'),() => $('open').click()));
      listEl.append(li);
    }
  } else {
    const favIds = (state.favorites || []).filter(id => items.has(id));
    if (favIds.length) {
      makeEntry(tr('お気に入り','Favorites'),tr('{count}曲','{count} tracks',{count:favIds.length}),makeThumb(favIds[0],'★'),false,() => {
        enqueue(favIds.map(id => items.get(id)).filter(Boolean),true);
      });
    }
    for (const list of state.lists || []) {
      const validIds = (list.ids || []).filter(id => items.has(id));
      makeEntry(list.name,tr('{count}曲','{count} tracks',{count:validIds.length}),makeThumb(validIds[0],'☰'),false,() => {
        if (validIds.length) enqueue(validIds.map(id => items.get(id)).filter(Boolean),true);
      });
    }
    if (!listEl.children.length) {
      const li = element('li',null,'music-quick-empty');
      li.append(element('span',tr('保存済みのプレイリストはありません。','No saved playlists.')));
      listEl.append(li);
    }
  }
}
async function initializeAudio() {
  if (audioPending) return audioPending;
  const trackRate = trackInfo.get(state?.queue?.[state?.index])?.audio?.[0]?.sampleRate || 48000;
  const up = state?.sound?.upsampleFactor === '4x' ? 4 : state?.sound?.upsampleFactor === '2x' ? 2 : 1;
  const targetRate = trackRate * up;
  const sampleRate = targetRate > 48000 ? Math.min(192000, targetRate) : undefined;
  audioPending = createAudioEffects(media,{sampleRate}).then(engine => {
    audio = engine;
    engine.brainwave = new OnigiriBrainwave.BrainwaveEngine(engine.context,engine.brainwaveBus);
    if (rampingScheduler) rampingScheduler.engine = engine.brainwave;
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
function effectiveTuningCents() {
  const mode = value('tuning');
  const semi = limit(Number(value('tuningSemitones')) || 0, -12, 12);
  if (mode === 'custom') {
    const targetHz = limit(Number(value('tuningHz')) || 440, 400, 466);
    const sourceHz = limit(Number(value('tuningSourceHz')) || 440, 400, 466);
    return 1200 * Math.log2(targetHz / sourceHz) + semi * 100;
  }
  const sourceHz = limit(Number(value('tuningSourceHz')) || 440, 400, 466);
  const sourceComp = Math.abs(sourceHz - 440) > 0.05 ? 1200 * Math.log2(440 / sourceHz) : 0;
  return (Number(mode) || 0) + sourceComp + semi * 100;
}
let lastDetectedA4 = null;
function detectTrackA4() {
  if (!audio?.preAnalyser || typeof OnigiriPitchDetector === 'undefined') return null;
  const bins = new Float32Array(audio.preAnalyser.frequencyBinCount);
  audio.preAnalyser.getFloatFrequencyData(bins);
  const mag = new Float64Array(bins.length);
  for (let i = 0; i < bins.length; i++) mag[i] = Math.pow(10, Math.max(-100, bins[i]) / 20);
  const res = OnigiriPitchDetector.detectA4FromSpectrum(mag, audio.context.sampleRate, audio.preAnalyser.fftSize);
  if (res && res.confidence > 0.05) {
    lastDetectedA4 = res;
    if ($('detectedA4Out')) {
      $('detectedA4Out').value = `A4 = ${res.a4Hz} Hz (${Math.round(res.confidence * 100)}%)`;
    }
    if ($('tuningSourceHz') && Math.abs(res.a4Hz - 440) >= 0.5 && res.confidence >= 0.25) {
      write('tuningSourceHz', res.a4Hz);
      updateAudio();
    }
  } else if ($('detectedA4Out')) {
    $('detectedA4Out').value = tr('検出中（再生してください）', 'Play audio to detect');
  }
  return res;
}
const varispeedTuning = () => value('tuningMode') !== 'preserve' && Math.abs(effectiveTuningCents()) > .001 && (!value('pitch') || (Math.abs(limit(value('fineSpeed'),.25,3) - 1) <= .001 && !smartBoosted));
const tuningFactor = () => varispeedTuning() ? 2 ** (effectiveTuningCents() / 1200) : 1;
let preSpecBuf, postSpecBuf, gonioBuf, abLastLufs = null;
function updateAudio() {
  setSourceRate();
  if (!audio) { media.volume = Number(value('volume')); return; }
  media.volume = 1;
  const {context,volume,offset} = audio;
  const vol = Number(value('volume'));
  volume.gain.setTargetAtTime(vol * sleepFactor,context.currentTime,.025);
  audio.setMainVolume?.(vol);
  const activeSound = soundPanel?.isABBypass?.() ? OnigiriSound.settings({...state.sound, pureDirect:true}) : state.sound;
  audio.setSound(activeSound);
  const norm = Boolean(value('normalize'));
  const rgDb = current && Number.isFinite(state?.metadata?.[current.id]?.replayGainDb) ? state.metadata[current.id].replayGainDb : null;
  const useReplayGain = norm && rgDb !== null;
  audio.setReplayGain?.(useReplayGain ? rgDb : 0);
  const cents = effectiveTuningCents();
  audio.setPitch(varispeedTuning() ? 0 : cents, norm && !useReplayGain);
  const delaySeconds = limit(value('audioOffset'),0,2);
  offset.delayTime.setTargetAtTime(delaySeconds,context.currentTime,.03);
  audio.setDelay?.(delaySeconds > .0001);
}
let crossfadeNode, crossfadeGainNode, crossfadeTimer = 0, crossfading = false;
function stopCrossfadeDeck() {
  clearTimeout(crossfadeTimer);
  crossfading = false;
  const deck = $('crossfadeDeck');
  if (deck && !deck.paused) { try { deck.pause(); } catch {} }
}
async function pollCrossfade() {
  const cfSec = limit(Number(state?.crossfadeSeconds ?? value('crossfadeSeconds')) || 0,0,12);
  if (cfSec <= 0 || crossfading || !current || current.youtube || isVideoItem(current) || playbackPaused() || gapless?.active || segment.length === 2) return;
  if (value('repeat') === 'one') return;
  const dur = media.duration, pos = media.currentTime;
  if (!Number.isFinite(dur) || dur <= cfSec + 2 || dur - pos > cfSec || dur - pos <= .15) return;
  const nextIndex = state.index + 1 < state.queue.length ? state.index + 1 : (value('repeat') === 'all' && state.queue.length > 1 ? 0 : -1);
  if (nextIndex < 0) return;
  const nextItem = items.get(state.queue[nextIndex]);
  if (!nextItem || nextItem.youtube || nextItem.missing || isVideoItem(nextItem)) return;
  crossfading = true;
  const deck = $('crossfadeDeck');
  if (deck && media.currentSrc) {
    try {
      if (audio && !crossfadeNode) {
        crossfadeNode = audio.context.createMediaElementSource(deck);
        crossfadeGainNode = audio.context.createGain();
        crossfadeNode.connect(crossfadeGainNode).connect(audio.input);
      }
      deck.src = media.currentSrc;
      deck.currentTime = media.currentTime;
      deck.playbackRate = media.playbackRate;
      deck.preservesPitch = media.preservesPitch;
      const actualDur = Math.max(.3,Math.min(cfSec,dur - pos));
      if (audio && crossfadeGainNode) {
        const t = audio.context.currentTime;
        crossfadeGainNode.gain.cancelScheduledValues(t);
        crossfadeGainNode.gain.setValueAtTime(1,t);
        crossfadeGainNode.gain.linearRampToValueAtTime(0,t + actualDur);
      } else {
        deck.volume = Number(value('volume'));
      }
      await deck.play().catch(() => {});
      crossfadeTimer = setTimeout(() => { try { deck.pause(); } catch {} crossfading = false; },actualDur * 1000 + 80);
      await select(nextIndex,{autoplay:true,manual:false});
      if (audio) {
        const t = audio.context.currentTime;
        audio.fade.gain.cancelScheduledValues(t);
        audio.fade.gain.setValueAtTime(0,t);
        audio.fade.gain.linearRampToValueAtTime(1,t + actualDur);
      }
      return;
    } catch {}
  }
  crossfading = false;
}
async function refreshAudioDevices() {
  const selectEl = $('audioOutputDevice');
  if (!selectEl || !navigator.mediaDevices?.enumerateDevices) return;
  try {
    const devices = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audiooutput');
    const selected = state?.audioDeviceId || '';
    const defaultDev = devices.find(d => d.deviceId === 'default');
    const defaultLabel = defaultDev?.label
      ? `${tr('システム既定','System default')} (${defaultDev.label.replace(/^Default\s*-\s*/i,'')})`
      : tr('システム既定','System default');
    selectEl.replaceChildren(option(defaultLabel,''));
    const seen = new Set(['','default']);
    for (const dev of devices) {
      if (!dev.deviceId || seen.has(dev.deviceId)) continue;
      seen.add(dev.deviceId);
      const label = dev.label || tr('オーディオ出力','Audio output') + ` (${dev.deviceId.slice(0,6)})`;
      selectEl.append(option(label,dev.deviceId));
    }
    selectEl.value = seen.has(selected) ? selected : '';
  } catch {}
}
async function applyAudioOutputDevice(deviceId, {autoProfile = true} = {}) {
  const id = deviceId || '';
  state.audioDeviceId = id;
  try { if (typeof media.setSinkId === 'function') await media.setSinkId(id); } catch {}
  try { if (typeof $('crossfadeDeck')?.setSinkId === 'function') await $('crossfadeDeck').setSinkId(id); } catch {}
  try { if (typeof audio?.context?.setSinkId === 'function') await audio.context.setSinkId(id); } catch {}
  if (autoProfile && state.autoDeviceProfile) {
    const devKey = id || 'default';
    const fullProf = state.deviceSoundProfiles?.[devKey];
    if (fullProf) {
      state.sound = OnigiriSound.settings(fullProf.sound);
      if (fullProf.tuning !== undefined) write('tuning', String(fullProf.tuning));
      if (fullProf.tuningHz !== undefined) write('tuningHz', String(fullProf.tuningHz));
      if (Number.isFinite(fullProf.maxVolume) && Number(value('volume')) > fullProf.maxVolume) {
        write('volume', fullProf.maxVolume);
        syncMixer();
      }
      soundPanel?.replace(state.sound);
      syncOutputProfile();
      if (await awakeAudio()) updateAudio();
      status(tr('デバイス別音質プロファイルを自動適用しました','Auto-applied device sound profile'),2200);
    } else {
      const mapped = state.deviceProfiles?.[devKey];
      if (mapped && outputProfiles[mapped]) {
        await applyOutputProfile(mapped,{fromAuto:true});
        status(tr('出力プロファイルを自動切替しました: ','Auto-switched output profile: ') + mapped,2200);
      }
    }
  }
  save();
}
function syncMixer() {
  write('mixMusic',value('volume'));
  $('volume').style.setProperty('--fill',(100*Number(value('volume')))+'%');
  for (const id of ['mixMusic',...mixerFields]) $(id+'Level').value = Math.round(Number(value(id))*100)+'%';
  $('mixerMasterLevel').value = Math.round(Number(value('mixerMaster'))*100)+'%';
  document.querySelectorAll('[data-mixer-mute]').forEach(button => {
    const muted = Boolean(state?.mixerMutes?.[button.dataset.mixerMute]);
    button.setAttribute('aria-pressed',String(muted));
    button.textContent = muted ? tr('消音中','Muted') : tr('消音','Mute');
  });
}
function syncRelaxSceneButtons() {
  const del = $('relaxSceneDelete');
  if (!del) return;
  const selected = $('relaxScene')?.value || '';
  del.hidden = !(state?.relaxScenes || []).some(item => item.id === selected);
}
function renderRelaxScenes() {
  const select = $('relaxScene');
  const current = select.value;
  select.replaceChildren(new Option(tr('手動設定','Manual'),''));
  const groups = [
    [tr('内蔵シーン','Built-in scenes'),Object.entries(builtInRelaxScenes).map(([id,scene]) => [id,tr(scene.name,scene.en || scene.name)])],
    [tr('保存したシーン','Saved scenes'),(state?.relaxScenes || []).map(scene => [scene.id,scene.name])]
  ];
  for (const [label,entries] of groups) if (entries.length) {
    const group = document.createElement('optgroup'); group.label = label;
    for (const [id,name] of entries) group.append(new Option(name,id));
    select.append(group);
  }
  select.value = [...select.options].some(option => option.value === current) ? current : '';
  syncRelaxSceneButtons();
  if (state) renderMeditationChoices();
}
function applyRelaxScene(id) {
  syncRelaxSceneButtons();
  const scene = builtInRelaxScenes[id] || (state.relaxScenes || []).find(item => item.id === id);
  if (!scene) return;
  for (const name of ambienceModes) write(name+'Volume',scene.levels?.[name] ?? 0);
  write('toneVolume',scene.levels?.toneVolume ?? 0);
  if (scene.brainwave) {
    if (OnigiriBrainwave.MODES.includes(scene.brainwave.mode)) state.brainwaveMode = scene.brainwave.mode;
    if (toneFrequencies.includes(Number(scene.brainwave.frequency))) write('toneFrequency',scene.brainwave.frequency);
    write('brainwaveOctave',Boolean(scene.brainwave.octaveDown));
    if (scene.brainwave.deltaHz) write('brainwaveDelta',scene.brainwave.deltaHz);
    if (scene.brainwave.toneShape) write('brainwaveToneShape',scene.brainwave.toneShape);
    if (scene.brainwave.pulseShape) write('brainwavePulseShape',scene.brainwave.pulseShape);
  }
  state.mixerMutes = {};
  syncMixer(); updateAmbience(); updateTone(); save();
  status(tr('シーンを適用しました。','Scene applied.'),1800);
}
async function saveRelaxScene() {
  const name = await named(tr('シーンを保存','Save relaxation scene'),tr('シーン名','Scene name'));
  if (!name) return;
  const id = 'custom-'+Date.now().toString(36);
  state.relaxScenes ||= [];
  state.relaxScenes.push({
    id,
    name,
    levels:Object.fromEntries([...ambienceModes.map(mode => [mode,Number(value(mode+'Volume'))]),['toneVolume',Number(value('toneVolume'))]]),
    brainwave:{
      mode:brainwaveMode(),
      frequency:Number(value('toneFrequency')),
      octaveDown:Boolean(value('brainwaveOctave')),
      deltaHz:Number(value('brainwaveDelta')),
      toneShape:value('brainwaveToneShape') || 'sine',
      pulseShape:value('brainwavePulseShape') || 'soft'
    }
  });
  renderRelaxScenes();
  $('relaxScene').value = id;
  syncRelaxSceneButtons();
  save();
  status(tr('シーンを保存しました。','Scene saved.'),1800);
}
function deleteRelaxScene() {
  const selected = $('relaxScene')?.value || '';
  const target = (state.relaxScenes || []).find(item => item.id === selected);
  if (!target) return;
  state.relaxScenes = state.relaxScenes.filter(item => item.id !== selected);
  if (value('meditationScene') === selected) write('meditationScene','');
  $('relaxScene').value = '';
  renderRelaxScenes();
  save();
  status(tr('シーンを削除しました。','Scene deleted.'),1800);
}
function updateAmbience(fading = .08) {
  const levels = Object.fromEntries(ambienceModes.map(name => {
    const level = state?.mixerMutes?.[name] ? 0 : Number(value(name+'Volume')) * Number(value('mixerMaster'));
    const sessionLevel = session?.levels ? Number(session.levels[name]) || 0 :
      session ? (session.sound === name ? Math.max(level,.38) : 0) : level;
    return [name,(session?.pausedAt ? 0 : sessionLevel)*sleepFactor];
  }));
  audio?.setAmbienceMix(levels,fading);
  if (!visualizerFrame && state?.visualizer !== false) drawVisualizer();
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
let rampingScheduler;
function brainwaveMode() {
  return OnigiriBrainwave.MODES.includes(state?.brainwaveMode) ? state.brainwaveMode : 'pure';
}
function renderRampingPresets() {
  const select = $('rampingPreset');
  if (!select || !rampingScheduler) return;
  const currentId = rampingScheduler.presetId || value('rampingPreset') || 'deepMeditation';
  select.replaceChildren();
  for (const [id,p] of Object.entries(OnigiriRamping.PRESETS)) {
    select.append(new Option(tr(p.ja,p.en),id));
  }
  const customs = Object.values(rampingScheduler.customPresets || {});
  if (customs.length) {
    const group = document.createElement('optgroup');
    group.label = tr('カスタムプリセット','Custom presets');
    for (const p of customs) group.append(new Option(p.ja,p.id));
    select.append(group);
  }
  select.value = rampingScheduler.allPresets()[currentId] ? currentId : 'deepMeditation';
  $('rampingDelete').hidden = !rampingScheduler.preset?.custom;
}
async function openRampingBuilder() {
  const nameInput = textInput('text',tr('マイランピング','My Ramping'));
  const carrierSelect = element('select');
  for (const hz of toneFrequencies) carrierSelect.append(new Option(`${hz} Hz`,String(hz)));
  carrierSelect.value = value('toneFrequency') || '432';
  const octaveInput = document.createElement('input');
  octaveInput.type = 'checkbox';
  octaveInput.checked = Boolean(value('brainwaveOctave'));
  const modeSelect = element('select');
  for (const [val,lbl] of [['binaural','Binaural'],['monaural','Monaural'],['isochronic','Pulse']]) {
    modeSelect.append(new Option(lbl,val));
  }
  modeSelect.value = brainwaveMode() === 'pure' ? 'binaural' : brainwaveMode();
  const bellInput = document.createElement('input');
  bellInput.type = 'checkbox';
  bellInput.checked = true;

  const phasesBox = element('div',null,'ramping-builder-phases');
  const phaseRows = [];
  const addPhaseRow = (label = tr('フェーズ','Phase'), min = 5, startHz = 14, endHz = 6) => {
    const row = element('div',null,'row');
    const lbl = textInput('text',label);
    lbl.style.width = '7rem';
    const dur = document.createElement('input');
    dur.type = 'number'; dur.min = '0.5'; dur.max = '180'; dur.step = '0.5'; dur.value = String(min); dur.style.width = '4.5rem';
    const sHz = document.createElement('input');
    sHz.type = 'number'; sHz.min = '0.5'; sHz.max = '45'; sHz.step = '0.5'; sHz.value = String(startHz); sHz.style.width = '4.5rem';
    const eHz = document.createElement('input');
    eHz.type = 'number'; eHz.min = '0.5'; eHz.max = '45'; eHz.step = '0.5'; eHz.value = String(endHz); eHz.style.width = '4.5rem';
    const rm = button('×',() => {
      if (phaseRows.length <= 1) return;
      const idx = phaseRows.indexOf(entry);
      if (idx >= 0) phaseRows.splice(idx,1);
      row.remove();
    });
    const entry = {lbl,dur,sHz,eHz};
    phaseRows.push(entry);
    row.append(lbl,dur,element('span',tr('分','m')),sHz,element('span','→'),eHz,element('span','Hz'),rm);
    phasesBox.append(row);
  };
  addPhaseRow(tr('導入','Descent'),5,14,6);
  addPhaseRow(tr('維持','Sustain'),10,6,6);
  addPhaseRow(tr('覚醒','Ascent'),5,6,12);
  const addPhaseBtn = button(tr('+ フェーズ追加','+ Add phase'),() => addPhaseRow(tr('フェーズ','Phase'),5,10,10));

  const ok = await modal(
    tr('カスタムランピングを作成','Create custom ramping'),
    labelled(tr('プリセット名','Preset name'),nameInput),
    labelled(tr('キャリア周波数','Carrier Hz'),carrierSelect),
    labelled('-1 Oct',octaveInput),
    labelled(tr('出力モード','Mode'),modeSelect),
    labelled(tr('終了時にベル','Bell at end'),bellInput),
    phasesBox,
    addPhaseBtn
  );
  if (!ok) return;
  const phases = phaseRows.map(({lbl,dur,sHz,eHz}) => ({
    labelJa: lbl.value.trim() || 'フェーズ',
    labelEn: lbl.value.trim() || 'Phase',
    durationSec: Math.max(10, Math.round((Number(dur.value) || 5) * 60)),
    startHz: limit(sHz.value,.5,45),
    endHz: limit(eHz.value,.5,45)
  }));
  const id = 'custom-' + Date.now().toString(36);
  state.rampingPresets ||= [];
  state.rampingPresets.push({
    id,
    name: nameInput.value.trim() || tr('マイランピング','My Ramping'),
    carrierHz: Number(carrierSelect.value) || 432,
    octaveDown: octaveInput.checked,
    mode: modeSelect.value,
    endWithBell: bellInput.checked,
    phases
  });
  rampingScheduler.setCustomPresets(state.rampingPresets);
  renderRampingPresets();
  rampingScheduler.setPreset(id);
  write('rampingPreset',id);
  save();
}
function renderRampingUI() {
  if (!rampingScheduler) return;
  const {status:st,preset,totalSec} = rampingScheduler;
  const elapsed = rampingScheduler.currentElapsed();
  const remain = Math.max(0,Math.ceil(totalSec - elapsed));
  const delta = rampingScheduler.deltaAt(elapsed);
  const phInfo = rampingScheduler.phaseAt(elapsed);
  const phLabel = tr(phInfo.labelJa,phInfo.labelEn);
  $('rampingStart').hidden = st === 'running';
  $('rampingStart').textContent = st === 'paused' ? tr('再開','Resume') : tr('開始','Start');
  $('rampingPause').hidden = st !== 'running';
  $('rampingDelete').hidden = !preset?.custom;
  $('rampingStatus').textContent = st === 'idle'
    ? `${clock(totalSec)} · ${preset.phases[0].startHz.toFixed(1)}→${preset.phases.at(-1).endHz.toFixed(1)} Hz`
    : `${phLabel ? phLabel + ' · ' : ''}${clock(remain)} · Δ ${delta.toFixed(1)} Hz`;
  const svg = $('rampingGraph');
  if (!svg) return;
  svg.setAttribute('aria-valuemin','0');
  svg.setAttribute('aria-valuemax',String(totalSec));
  svg.setAttribute('aria-valuenow',String(Math.round(elapsed)));
  const w = 320, h = 72, padX = 8, padY = 10, maxHz = 45;
  const xAt = sec => padX + (totalSec > 0 ? (sec / totalSec) * (w - padX * 2) : 0);
  const yAt = hz => h - padY - (Math.min(maxHz,Math.max(0,hz)) / maxHz) * (h - padY * 2);
  let t = 0;
  const pts = [`${xAt(0).toFixed(1)},${yAt(preset.phases[0].startHz).toFixed(1)}`];
  for (const ph of preset.phases) {
    t += ph.durationSec;
    pts.push(`${xAt(t).toFixed(1)},${yAt(ph.endHz).toFixed(1)}`);
  }
  const cx = xAt(elapsed).toFixed(1), cy = yAt(delta).toFixed(1);
  svg.innerHTML = `<line x1="${padX}" y1="${h-padY}" x2="${w-padX}" y2="${h-padY}" stroke="var(--line)" stroke-width="1"/>`
    + `<polyline fill="none" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round" points="${pts.join(' ')}"/>`
    + `<line x1="${cx}" y1="4" x2="${cx}" y2="${h-4}" stroke="var(--teal)" stroke-width="1.5" stroke-dasharray="3 2"/>`
    + `<circle cx="${cx}" cy="${cy}" r="3.5" fill="var(--teal)"/>`;
}
function syncBrainwaveWithTuning() {
  if (!value('musicBwFollowTuning')) return false;
  if (value('tuningMode') === 'off') return false;
  const targetHz = Number(value('tuning'));
  if (!toneFrequencies.includes(targetHz)) return false;
  if (Number(value('toneFrequency')) === targetHz) return false;
  write('toneFrequency',targetHz);
  return true;
}
function updateTone() {
  const mode = brainwaveMode();
  const frequency = toneFrequencies.includes(Number(value('toneFrequency'))) ? Number(value('toneFrequency')) : 528;
  const octaveDown = Boolean(value('brainwaveOctave'));
  const deltaHz = limit(value('brainwaveDelta'),.5,45);
  const toneShape = value('brainwaveToneShape') === 'warm' ? 'warm' : 'sine';
  const pulseShape = value('brainwavePulseShape') === 'sharp' ? 'sharp' : 'soft';
  const info = OnigiriBrainwave.computeFrequencies(frequency,deltaHz,mode,octaveDown);
  $('toneName').textContent = (octaveDown ? info.carrier : frequency)+' Hz';
  $('brainwaveDeltaOut').textContent = deltaHz.toFixed(1)+' Hz';
  $('brainwaveFreqReadout').textContent = mode === 'pure'
    ? `${info.carrier.toFixed(1)} Hz`
    : mode === 'isochronic'
      ? `${info.carrier.toFixed(1)} Hz · Pulse ${info.delta.toFixed(1)} Hz`
      : `L ${info.left.toFixed(1)} Hz | R ${info.right.toFixed(1)} Hz (Δ ${info.delta.toFixed(1)} Hz)`;
  for (const btn of document.querySelectorAll('[data-bw-mode]')) {
    btn.setAttribute('aria-pressed',String(btn.dataset.bwMode === mode));
  }
  const musicPausedMute = state?.purpose === 'music' && Boolean(value('musicBwFollowPlay')) && playbackPaused();
  const level = session
    ? (session.pausedAt ? 0 : Number(session.levels?.toneVolume) || 0)
    : (musicPausedMute || state?.mixerMutes?.tone ? 0 : Number(value('toneVolume')) * Number(value('mixerMaster')));
  const active = level > 0 || rampingScheduler?.status === 'running';
  $('musicBrainwaveToggle').setAttribute('aria-pressed',String(active));
  if (Number($('musicBrainwaveVol').value) !== Number(value('toneVolume'))) $('musicBrainwaveVol').value = value('toneVolume');
  if (!audio?.brainwave) return;
  const gainLevel = Math.min(OnigiriBrainwave.MAX_SAFE_GAIN, level * .5 * sleepFactor);
  if (rampingScheduler?.status === 'running') {
    const rampBase = session && session.rampingSynced
      ? (session.pausedAt ? 0 : Math.max(.16, Number(value('toneVolume')) * Number(value('mixerMaster'))))
      : (state?.mixerMutes?.tone ? 0 : Number(value('toneVolume')) * Number(value('mixerMaster')));
    const rampGain = Math.min(OnigiriBrainwave.MAX_SAFE_GAIN, rampBase * .5 * sleepFactor);
    rampingScheduler.updateControls({gainLevel:rampGain,toneShape,pulseShape});
  } else {
    audio.brainwave.setParams({carrierHz:frequency,deltaHz,mode,octaveDown,toneShape,pulseShape,gainLevel});
  }
  audio.setBrainwaveActive(gainLevel > 0 || rampingScheduler?.status === 'running');
  if (!visualizerFrame && state?.visualizer !== false) drawVisualizer();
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
  if (!value('gaplessToggle') || Number(value('fineSpeed')) !== 1 || varispeedTuning() || timer?.waiting || segment.length === 2 || replayRate) return -1;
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
  loadSidecarSubtitles(item).catch(() => {});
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
function rememberTrackSettings() {
  if (!current || !state) return;
  state.trackSettings ||= {};
  const speed = limit(value('fineSpeed'),.25,3);
  const loop = segment.length === 2 ? [...segment] : undefined;
  delete state.trackSettings[current.id];
  if (speed !== 1 || loop) state.trackSettings[current.id] = {speed,...(loop ? {segment:loop} : {})};
  const keys = Object.keys(state.trackSettings);
  if (keys.length > 200) delete state.trackSettings[keys[0]];
}
function restoreTrackSettings(id) {
  const saved = state?.trackSettings?.[id];
  const currentSpeed = limit(value('fineSpeed'),.25,3);
  smartBoosted = false;
  smartSilenceCount = 0;
  setSpeed(currentSpeed !== 1 ? currentSpeed : (saved?.speed ?? 1));
  segment = Array.isArray(saved?.segment) && saved.segment.length === 2 ? [...saved.segment] : [];
  audio?.resetMeters?.();
  const item = items.get(id);
  const albumKey = item ? (state?.metadata?.[id]?.album || item.album || '') : '';
  const mem = state?.trackSoundMemory?.[id] || (albumKey ? state?.albumSoundMemory?.[albumKey] : null);
  if (mem) {
    if (mem.sound) {
      state.sound = OnigiriSound.settings(mem.sound);
      soundPanel?.replace(state.sound);
      syncOutputProfile();
    }
    if (mem.tuning !== undefined) write('tuning', String(mem.tuning));
    if (mem.tuningHz !== undefined) write('tuningHz', String(mem.tuningHz));
    if (mem.tuningSemitones !== undefined) write('tuningSemitones', String(mem.tuningSemitones));
    updateAudio();
  }
}
function syncOutputProfile() {
  for (const btn of document.querySelectorAll('[data-profile]')) {
    const profile = outputProfiles[btn.dataset.profile];
    const active = profile && Object.entries(profile).every(([key,val]) => state?.sound?.[key] === val);
    btn.setAttribute('aria-pressed',String(Boolean(active)));
  }
}
async function applyOutputProfile(name, {fromAuto = false} = {}) {
  const profile = outputProfiles[name];
  if (!profile) return;
  state.sound = OnigiriSound.settings({...state.sound,...profile});
  soundPanel.replace(state.sound);
  syncOutputProfile();
  if (!fromAuto && state.autoDeviceProfile) {
    state.deviceProfiles ||= {};
    state.deviceProfiles[state.audioDeviceId || 'default'] = name;
  }
  if (await awakeAudio()) updateAudio();
  save();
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
async function select(index,{reset = false,manual = true,position,autoplay = true,converted = false,audioStream = null,speed} = {}) {
  const item = items.get(state.queue[index]);
  if (!item) return;
  const revision = ++generation;
  const savedPosition = state.positions[item.id];
  if (manual && position === undefined && autoplay && !item.youtube && Number.isFinite(savedPosition) && savedPosition >= 3) {
    position = await chooseResumePosition(item,savedPosition);
    if (revision !== generation) return;
  }
  sourceConversion?.abort();
  $('retry').hidden = true;
  status(tr('読み込み中…','Loading…'));
  if (autoplay && !item.youtube) await awakeAudio();
  if (revision !== generation) return;
  if (manual) await fadeOld();
  if (revision !== generation) return;
  if (state.queue[index] !== item.id) index = state.queue.indexOf(item.id);
  rememberPosition();
  rememberTrackSettings();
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
  state.playCounts ||= {};
  state.playCounts[item.id] = (state.playCounts[item.id] || 0) + 1;
  syncFavoriteButton();
  restoreTrackSettings(item.id);
  if (Number.isFinite(speed)) setSpeed(speed);
  replayRate = undefined;
  selectedTextTrack = undefined;
  $('title').textContent = itemName(item.id);
  $('convertDesktop').hidden = converted || !state.integrations?.convert || Boolean(item.youtube || item.url);
  const retry = async (options = {}) => {
    const slot = state.queue[state.index] === item.id ? state.index : state.queue.indexOf(item.id);
    return slot >= 0 && select(slot,{converted,audioStream,position,autoplay,speed,...options});
  };
  $('retry').onclick = () => retry().catch(error => status(error.message));
  $('external').hidden = !item.youtube;
  cancelSceneSearch();
  $('results').replaceChildren();
  $('caption').textContent = '';
  $('placeholder').hidden = Boolean(item.youtube || !item.videoHint);
  if (audio) {
    const time = audio.context.currentTime;
    audio.fade.gain.cancelScheduledValues(time);
    audio.fade.gain.setValueAtTime(1,time);
  }
  state.history = [item.id,...state.history.filter(id => id !== item.id)].slice(0,100);
  if (isAutoMediaMode()) {
    state.purpose = autoPurposeForItem(item);
    state.tab = 'queue';
    state.drawerOpen = true;
    state.drawerFull = false;
    renderMode();
  }
  renderLists();
  refreshArt();
  save();
  if (item.youtube) {
    media.hidden = true;
    $('embed').hidden = item.embeddable === false;
    if (!$('embed').hidden) $('embed').src = config.url + '/youtube/' + item.youtube + '?autoplay=' + Number(autoplay);
    status(tr('再生操作はYouTubeプレイヤー内で行えます。YouTubeでは現在時刻を取得できないため、しおりは利用できません。','Use the controls in the YouTube player. Bookmarks are unavailable because the current time cannot be read from YouTube.'),5000);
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
    setSourceRate();
    if (!gapless?.active) seek(position ?? state.positions[item.id] ?? 0);
    state.metadata[item.id] = {...state.metadata[item.id], duration:Number.isFinite(media.duration) ? media.duration : (state.metadata[item.id]?.duration || 0)};
    if (isAutoMediaMode() && !item.youtube) {
      const nextPurpose = media.videoWidth > 0 ? 'video' : 'music';
      if (state.purpose !== nextPurpose) { state.purpose = nextPurpose; renderMode(); }
    }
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
  if (!item.url) {
    inspectItem(item,true).catch(() => {});
    loadSidecarSubtitles(item).catch(() => {});
  }
}
async function play(revision = generation) {
  if (!current) { if (state.queue.length) return select(Math.max(0,state.index)); return open(); }
  if (current.youtube) return;
  const attempt = ++gaplessAttempt;
  await awakeAudio();
  if (revision !== generation || attempt !== gaplessAttempt) return;
  updateAudio();
  if (gapless && value('gaplessToggle') && Number(value('fineSpeed')) === 1 && !varispeedTuning() && !replayRate && gaplessSource(state.index)) {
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
  stopCrossfadeDeck();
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
  syncFavoriteButton();
  if (isAutoMediaMode()) renderMode();
  renderLists();
  trackControls();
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
  if (natural && value('repeat') === 'one') return select(state.index,{manual:false,position:0,speed:limit(value('fineSpeed'),.25,3)});
  // Metadata and media callbacks can briefly update `current` before the
  // queue index is persisted. Resolve the active position from the item too,
  // so transport buttons never become no-ops during playback.
  const activeIndex = current ? state.queue.indexOf(current.id) : -1;
  const baseIndex = activeIndex >= 0 ? activeIndex : state.index;
  const speed = limit(value('fineSpeed'),.25,3);
  if (activeIndex >= 0 && state.index !== activeIndex) state.index = activeIndex;
  let index = baseIndex + step;
  if (step < 0 && playbackTime() > 3) return seek(0);
  if (value('repeat') === 'all' && state.queue.length) index = (index + state.queue.length) % state.queue.length;
  if (index >= 0 && index < state.queue.length) return select(index,{manual:!natural,position:natural ? 0 : undefined,speed});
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
function addFilesToLibrary(list) {
  const entries = list.filter(Boolean);
  if (!entries.length) return;
  for (const item of entries) items.set(item.id,item);
  renderLists();
  save();
  inspectCatalog(entries.slice(0,120)).then(renderLists);
  status(tr('{count}件をライブラリへ追加しました。','Added {count} item(s) to library.',{count:entries.length}),2600);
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
function appendToQueue(ids) {
  const added = ids.filter(id => items.has(id));
  state.queue.push(...added);
  gapless?.schedule(); renderLists(); save();
  status(tr('再生キューの末尾に{count}曲を追加しました。','Added {count} tracks to the end of the queue.',{count:added.length}));
}
function setSourceRate() {
  const base = limit(value('fineSpeed'),.25,3);
  const effective = smartBoosted ? Math.max(base,Math.min(3,base*1.75)) : base;
  const rate = effective * tuningFactor();
  media.defaultPlaybackRate = rate;
  media.playbackRate = rate;
  media.preservesPitch = varispeedTuning() ? false : value('pitch');
}
function setSpeed(speed) {
  speed = limit(speed,.25,3);
  if (state && Math.abs(speed - 1) >= .005) state.lastNonOneSpeed = speed;
  write('fineSpeed',speed);
  $('speed').value = String(speed).replace(/^0\./,'.');
  const wasGapless = Boolean(gapless?.active);
  if (wasGapless && speed !== 1) pausePlayback();
  updateAudio();
  if (wasGapless && speed !== 1) play();
}
async function resetAudioPlayback() {
  const resume = Boolean(gapless?.active);
  if (resume) pausePlayback();
  state.sound = OnigiriSound.settings();
  state.trackSettings = {};
  segment = [];
  replayRate = undefined;
  smartBoosted = false;
  smartSilenceCount = 0;
  for (const id of ['fineSpeed','smartSpeed','pitch','subtitleOffset','audioOffset','fade','fadeMs','normalize','tuning','tuningMode','tuningHz','tuningSourceHz','tuningSemitones','repeat','gaplessToggle',...mixerFields,'mixerMaster','toneFrequency']) {
    const el = $(id);
    if (!el) continue;
    if (el.type === 'checkbox') el.checked = el.defaultChecked;
    else if (el.tagName === 'SELECT') el.selectedIndex = Math.max(0,Array.from(el.options).findIndex(option => option.defaultSelected));
    else el.value = el.defaultValue;
  }
  state.mixerMutes = {};
  state.activePreset = '';
  $('relaxScene').value = '';
  $('presets').value = '';
  $('videoReset').click();
  setSpeed(1);
  soundPanel.replace(state.sound);
  syncOutputProfile();
  syncMixer();
  updateAudio();
  audio?.clearReverb();
  audio?.setCustomIR?.(null);
  audio?.setGainMatchOffset?.(0);
  updateAmbience();
  updateTone();
  gapless?.schedule();
  showCaption();
  updateTime();
  await save(true);
  if (resume) await play();
  status(tr('音響・再生設定を初期化しました。','Sound and playback settings reset.'));
}
function refreshArt() {
  const cover = art.get(current?.id);
  const name = current ? itemName(current.id) : '';
  $('aiCurrentMedia').textContent = current ? tr('再生中: {name}','Now playing: {name}',{name}) : tr('再生中のメディアはありません','Nothing playing');
  updateAIContext();
  const hasVideo = Boolean(media.videoWidth || current?.youtube);
  $('artwork').hidden = !cover || Boolean(media.videoWidth) || Boolean(current?.youtube);
  for (const id of ['artwork','musicArtwork','transportArtwork']) {
    if (cover) $(id).src = cover;
    else $(id).removeAttribute('src');
    if (id !== 'artwork') $(id).hidden = !cover;
  }
  $('stage').classList.toggle('is-playing-video',hasVideo);
  $('stage').classList.toggle('is-playing-youtube',Boolean(current?.youtube));
  $('placeholder').hidden = Boolean(current?.youtube || media.videoWidth || cover);
  $('stageTitle').textContent = $('musicTitle').textContent = name || tr('再生するメディアを選択','Ready to play');
  $('title').textContent = name || '—';
  $('title').title = name;
  $('stageHint').hidden = Boolean(current);
  $('stageOpen').hidden = Boolean(current);
  $('stageUrlEntry').hidden = Boolean(current);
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
  if (!item || item.youtube || item.url || item.missing) return;
  const info = trackInfo.get(item.id) || await api.inspect(item.id);
  trackInfo.set(item.id,info);
  state.metadata[item.id] = {
    ...{artist:info.artist,album:info.album,title:info.title,duration:info.duration,hasVideo:info.hasVideo,replayGainDb:info.replayGainDb},
    ...state.metadata[item.id],
    ...(info.replayGainDb != null ? {replayGainDb:info.replayGainDb} : {}),
    ...(info.hasVideo !== undefined ? {hasVideo:info.hasVideo} : {})
  };
  if (info.artworkDataUrl && !art.has(item.id)) {
    art.set(item.id,info.artworkDataUrl);
  }
  if (current?.id === item.id) {
    $('title').textContent = itemName(item.id);
    trackControls();
    refreshArt();
    updateAudio();
  }
  renderMusicBrowser();
  applyMetaToDom(item.id);
  save();
  if (cover && info.artwork !== undefined && !art.has(item.id)) {
    const image = await api.extract(item.id,info.artwork,true);
    if (art.has(item.id)) return;
    art.set(item.id,image);
    if (current?.id === item.id) refreshArt();
    renderMusicBrowser();
  }
}
async function inspectCatalog(entries) {
  for (let index=0; index<entries.length; index+=3) {
    const result = await Promise.allSettled(entries.slice(index,index+3).map(item => inspectItem(item)));
    if (result.every(entry => entry.status === 'rejected' && /ffprobe is unavailable/.test(entry.reason?.message))) break;
  }
}
async function loadSidecarSubtitles(item) {
  if (!item || item.youtube || item.url || !api.sidecarSubtitles) return;
  const sidecars = await api.sidecarSubtitles(item.id).catch(() => []);
  if (!sidecars?.length) return;
  const tracks = subtitleSets.get(item.id) || [];
  let added = false;
  for (const entry of sidecars) {
    if (tracks.some(track => track.name === entry.name)) continue;
    const parsed = parseSubtitles(entry.text,entry.name);
    if (parsed.length) { tracks.push({name:entry.name,cues:parsed}); added = true; }
  }
  if (!added) return;
  subtitleSets.set(item.id,tracks);
  state.subtitles = Object.fromEntries(subtitleSets);
  if (current?.id === item.id) trackControls();
  save(true);
}
function trackControls() {
  $('chapterMarks').replaceChildren();
  if (!current) {
    for (const id of ['subtitleTrack','secondarySubtitleTrack','audioTrack','chapters']) $(id).replaceChildren(option('—',''));
    return;
  }
  const tracks = Array.from(media.textTracks), external = subtitleSets.get(current.id) || [], info = trackInfo.get(current.id);
  const previous = $('subtitleTrack').value, prevSecondary = $('secondarySubtitleTrack').value;
  const subOptions = () => [option(tr('オフ','Off'),''),...external.map((track,i) => option(track.name,'e'+i)),...tracks.flatMap((track,i) => track.kind === 'chapters' ? [] : [option(track.label || track.language || String(i+1),'n'+i)])];
  $('subtitleTrack').replaceChildren(...subOptions(),...(info?.subtitles || []).map(track => option(track.name,'f'+track.index)));
  $('subtitleTrack').value = Array.from($('subtitleTrack').options).some(entry => entry.value === previous) ? previous : (external.length ? 'e0' : '');
  $('secondarySubtitleTrack').replaceChildren(...subOptions());
  $('secondarySubtitleTrack').value = Array.from($('secondarySubtitleTrack').options).some(entry => entry.value === prevSecondary) ? prevSecondary : '';
  $('secondarySubtitleTrack').disabled = $('secondarySubtitleTrack').options.length < 2;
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
let transcriptSnapshot = '', activeTranscriptIndex = -1;
function renderTranscriptLines() {
  const entries = cues();
  updateAIContext(entries);
  const snapshot = state.language+'|'+entries.map(cue => `${cue.startTime}:${cue.text}`).join('\n');
  if (snapshot === transcriptSnapshot) return;
  transcriptSnapshot = snapshot;
  activeTranscriptIndex = -1;
  if (!entries.length) {
    $('transcriptLines').replaceChildren(element('li',tr('字幕・文字起こしはありません。','No subtitles or transcript loaded.'),'item-detail'));
    return;
  }
  $('transcriptLines').replaceChildren(...entries.map(cue => {
    const li = document.createElement('li');
    const wrap = element('div',null,'transcript-cue-row');
    const jumpBtn = button(clock(cue.startTime)+'  '+cue.text.replace(/\n/g,' '),() => seek(cue.startTime + Number(value('subtitleOffset'))),'cue-jump');
    const loopBtn = controlHint(button('A–B',() => {
      const offset = Number(value('subtitleOffset'));
      const start = Math.max(0,cue.startTime + offset);
      const end = Math.max(start + .2,cue.endTime + offset);
      segment = [start,end];
      gapless?.schedule();
      rememberTrackSettings();
      save();
      seek(start);
      play();
      status(tr('字幕区間をリピート: ','Looping subtitle: ') + clock(start) + ' – ' + clock(end),2400);
    },'cue-loop'),'この字幕をA–Bリピート','Loop this subtitle (A–B)');
    wrap.append(jumpBtn,loopBtn);
    li.append(wrap);
    return li;
  }));
}
function updateAIContext(entries = cues()) {
  const message = !current ? tr('場面検索・文字起こしは、まずファイルを開いてください。','Open a file to search scenes or transcribe.') :
    entries.length ? tr('字幕を選択中 · {count}行','Subtitles selected · {count} lines',{count:entries.length}) :
      current.youtube || current.url ? tr('字幕は未選択です。URLの文字起こしは利用できません。','No subtitles selected. URL transcription is not available.') :
        tr('字幕は未選択です。「字幕・文字起こし」から準備できます。','No subtitles selected. Prepare them under Transcript / Subtitles.');
  if ($('aiSubtitleState').textContent !== message) $('aiSubtitleState').textContent = message;
}
function updateTextTrack() {
  const selection = value('subtitleTrack'), secondary = value('secondarySubtitleTrack');
  selectedTextTrack = selection.startsWith('n') ? media.textTracks[Number(selection.slice(1))] : undefined;
  const secondaryNative = secondary.startsWith('n') ? media.textTracks[Number(secondary.slice(1))] : undefined;
  for (const track of media.textTracks) if (track.kind !== 'chapters') track.mode = track === selectedTextTrack || track === secondaryNative ? 'hidden' : 'disabled';
  renderTranscriptLines();
  showCaption();
}
function toggleSubtitles(enabled) {
  const select = $('subtitleTrack');
  if (!select || select.options.length < 2) return;
  if (enabled) {
    const candidate = [...select.options].find(option => option.value === subtitleToggleSelection && option.value) ||
      [...select.options].find(option => option.value);
    if (candidate) select.value = candidate.value;
  } else if (select.value) {
    subtitleToggleSelection = select.value;
    select.value = '';
  }
  updateTextTrack();
  save();
}
function cues(selection = value('subtitleTrack')) {
  if (selection.startsWith('e')) return subtitleSets.get(current?.id)?.[Number(selection.slice(1))]?.cues || [];
  if (selection.startsWith('n')) return Array.from(media.textTracks[Number(selection.slice(1))]?.cues || []);
  return [];
}
function addBookmark() {
  if (!current || current.youtube) {
    if (current?.youtube) status(tr('YouTubeでは現在時刻を取得できないため、しおりは利用できません。','Bookmarks are unavailable because the current time cannot be read from YouTube.'),5000);
    return;
  }
  const at = playbackTime();
  state.notes.push({id:current.id,time:at,text:tr('しおり','Bookmark')});
  renderLists(); save();
  status(tr('しおりを追加しました: ','Bookmark added: ')+clock(at),3500);
}
let captionSnapshot = '', shadowingCue = null, shadowingPausedEnd = -1;
function showCaption() {
  const time = playbackTime() - Number(value('subtitleOffset'));
  const entries = cues();
  renderTranscriptLines();
  const activeIndex = entries.findIndex(cue => cue.startTime <= time && cue.endTime > time);
  if (activeIndex !== activeTranscriptIndex) {
    const buttons = $('transcriptLines').querySelectorAll('button.cue-jump');
    if (activeTranscriptIndex >= 0) buttons[activeTranscriptIndex]?.classList.remove('is-active');
    if (activeIndex >= 0) {
      const target = buttons[activeIndex];
      target?.classList.add('is-active');
      if ($('transcriptPanel').open) target?.scrollIntoView({block:'nearest',behavior:'smooth'});
    }
    activeTranscriptIndex = activeIndex;
  }
  if (state?.shadowingMode && !playbackPaused() && entries.length && current && !current.youtube && segment.length !== 2) {
    if (activeIndex >= 0) {
      const cue = entries[activeIndex];
      if (!shadowingCue || shadowingCue.endTime !== cue.endTime) {
        if (Math.abs(cue.endTime - shadowingPausedEnd) > .15) shadowingCue = cue;
      }
    } else if (shadowingCue && time >= shadowingCue.endTime - .04) {
      shadowingPausedEnd = shadowingCue.endTime;
      shadowingCue = null;
      pausePlayback();
      status(tr('シャドーイング一時停止（Spaceで続行 / Rでリプレイ）','Shadowing paused (Space to continue / R to replay)'),3000);
    }
  } else if (!state?.shadowingMode) {
    shadowingCue = null; shadowingPausedEnd = -1;
  }
  const active = entries.filter(cue => cue.startTime <= time && cue.endTime > time);
  const caption = active.map(cue => cue.text).join('\n');
  const secondarySelection = value('secondarySubtitleTrack');
  const secondaryText = secondarySelection && secondarySelection !== value('subtitleTrack') ?
    cues(secondarySelection).filter(cue => cue.startTime <= time && cue.endTime > time).map(cue => cue.text).join('\n') : '';
  const nextSnapshot = `${caption}\u0000${secondaryText}`;
  if (nextSnapshot !== captionSnapshot) {
    captionSnapshot = nextSnapshot;
    if (!secondaryText) $('caption').textContent = caption;
    else {
      $('caption').replaceChildren(...(caption ? [document.createTextNode(caption)] : []),element('span',secondaryText,'caption-secondary'));
    }
  }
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
let videoRotation = 0;
function applyVideoTransform() {
  const mirror = $('videoMirror')?.checked;
  const bright = Number($('videoBrightness')?.value || 1);
  const contrast = Number($('videoContrast')?.value || 1);
  const sat = Number($('videoSaturation')?.value ?? 1);
  const zoom = Number($('videoZoom')?.value || 1);
  const aspect = $('videoAspect')?.value || 'auto';
  const parts = [];
  if (mirror) parts.push('scaleX(-1)');
  if (zoom !== 1) parts.push(`scale(${zoom})`);
  if (videoRotation) parts.push(`rotate(${videoRotation}deg)`);
  media.style.transform = parts.join(' ');
  const filters = [];
  if (bright !== 1) filters.push(`brightness(${bright})`);
  if (contrast !== 1) filters.push(`contrast(${contrast})`);
  if (sat !== 1) filters.push(`saturate(${sat})`);
  media.style.filter = filters.join(' ');
  if (aspect === 'cover') {
    media.style.objectFit = 'cover';
    media.style.aspectRatio = '';
  } else if (aspect && aspect !== 'auto') {
    media.style.objectFit = 'fill';
    media.style.aspectRatio = aspect;
  } else {
    media.style.objectFit = '';
    media.style.aspectRatio = '';
  }
}
function updateStageTools() {
  const hasVideo = Boolean(current && !current.youtube && media.videoWidth > 0);
  for (const [id,hidden] of [['stageVideo',!hasVideo],['stageShot',!hasVideo],['stagePip',!hasVideo || !document.pictureInPictureEnabled]]) {
    if ($(id).hidden !== hidden) $(id).hidden = hidden;
  }
  const pipPressed = String(Boolean(document.pictureInPictureElement));
  if ($('stagePip').getAttribute('aria-pressed') !== pipPressed) $('stagePip').setAttribute('aria-pressed',pipPressed);
}
async function togglePip() {
  if (!current || current.youtube || !media.videoWidth || !document.pictureInPictureEnabled) return;
  try {
    if (document.pictureInPictureElement) await document.exitPictureInPicture();
    else await media.requestPictureInPicture();
    updateStageTools();
  } catch (error) { status(error.message); }
}
function takeScreenshot() {
  if (!current || current.youtube || !media.videoWidth || !media.videoHeight) return;
  const canvas = document.createElement('canvas');
  canvas.width = media.videoWidth;
  canvas.height = media.videoHeight;
  canvas.getContext('2d').drawImage(media,0,0,canvas.width,canvas.height);
  canvas.toBlob(blob => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const stamp = clock(playbackTime()).replace(/:/g,'-');
    link.href = url;
    link.download = `onigiri-${itemName(current.id).replace(/\.[^.]+$/,'')}-${stamp}.png`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url),2000);
    status(tr('スクリーンショットを保存しました: ','Screenshot saved: ')+link.download);
  },'image/png');
}
let mediaSessionPrimerEl = null, mediaSessionPrimerUrl = '';
async function primeMediaSession() {
  if (!('mediaSession' in navigator) || !playbackPaused()) return;
  try {
    // Generate a 10-second 16-bit mono WAV at -84 dB (inaudible, non-zero power)
    // so Chromium AudioFocus registers Onigiri Player with macOS MPRemoteCommandCenter.
    const sampleRate = 8000, samples = sampleRate * 10;
    const buf = new ArrayBuffer(44 + samples * 2);
    const view = new DataView(buf);
    const str = (off, s) => { for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i)); };
    str(0, 'RIFF'); view.setUint32(4, 36 + samples * 2, true); str(8, 'WAVE');
    str(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true);
    view.setUint16(22, 1, true); view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true); view.setUint16(34, 16, true);
    str(36, 'data'); view.setUint32(40, samples * 2, true);
    const pcm = new Int16Array(buf, 44);
    for (let i = 0; i < samples; i++) pcm[i] = (i & 1) ? 2 : -2; // -84 dB dither
    if (mediaSessionPrimerUrl) URL.revokeObjectURL(mediaSessionPrimerUrl);
    mediaSessionPrimerUrl = URL.createObjectURL(new Blob([buf], {type:'audio/wav'}));
    const primer = mediaSessionPrimerEl || document.createElement('audio');
    mediaSessionPrimerEl = primer;
    primer.src = mediaSessionPrimerUrl;
    primer.volume = 1;
    await primer.play();
    await delay(250);
    if (playbackPaused()) {
      primer.pause();
      updateDesktopMediaSession();
    } else {
      primer.pause();
      primer.removeAttribute('src');
    }
  } catch {}
}
let mediaSessionKey = '', lastGlobalMediaKeyAt = 0;
function updateDesktopMediaSession() {
  if (!('mediaSession' in navigator)) return;
  const available = Boolean(current && !current.youtube);
  if (!available) {
    mediaSessionKey = '';
    navigator.mediaSession.playbackState = 'none';
    return;
  }
  const meta = state.metadata[current.id] || {};
  const cover = art.get(current.id) || '';
  const key = `${current.id}|${itemName(current.id)}|${meta.artist || ''}|${meta.album || ''}|${cover}`;
  if (key !== mediaSessionKey && typeof MediaMetadata === 'function') {
    mediaSessionKey = key;
    navigator.mediaSession.metadata = new MediaMetadata({
      title:itemName(current.id),
      artist:meta.artist || 'Onigiri Player',
      album:meta.album || '',
      ...(cover ? {artwork:[{src:cover}]} : {})
    });
  }
  navigator.mediaSession.playbackState = playbackPaused() ? 'paused' : 'playing';
  const duration = playbackLength();
  if (typeof navigator.mediaSession.setPositionState === 'function' && Number.isFinite(duration) && duration > 0) {
    try {
      navigator.mediaSession.setPositionState({duration,playbackRate:limit(value('fineSpeed'),.25,3),position:limit(playbackTime(),0,duration)});
    } catch {}
  }
}
let seekMarkersSnapshot = '';
function renderSeekMarkers() {
  const duration = playbackLength();
  const notes = current ? state.notes.filter(note => note.id === current.id) : [];
  const snapshot = duration > 0 ? `${current?.id}|${duration.toFixed(1)}|${segment.join(',')}|${notes.map(n => n.time.toFixed(1)).join(',')}` : '';
  if (snapshot === seekMarkersSnapshot) return;
  seekMarkersSnapshot = snapshot;
  $('seekMarkers').replaceChildren();
  if (!(duration > 0) || !current) return;
  if (segment.length === 2 && segment[1] > segment[0]) {
    const bar = element('span',null,'ab-range');
    bar.style.left = (100*limit(segment[0]/duration,0,1))+'%';
    bar.style.width = (100*limit((segment[1]-segment[0])/duration,0,1))+'%';
    $('seekMarkers').append(bar);
  } else if (segment.length === 1) {
    const point = element('span',null,'ab-point');
    point.style.left = (100*limit(segment[0]/duration,0,1))+'%';
    $('seekMarkers').append(point);
  }
  for (const note of notes) {
    if (!(note.time >= 0 && note.time <= duration)) continue;
    const pin = element('span',null,'note-pin');
    pin.style.left = (100*note.time/duration)+'%';
    $('seekMarkers').append(pin);
  }
}
let panicActive = false, panicReturnFocus = null, panicClockTimer = null;
function captureShortcutBinding(event) {
  if (['ShiftLeft','ShiftRight','ControlLeft','ControlRight','AltLeft','AltRight','MetaLeft','MetaRight','CapsLock'].includes(event.code)) return null;
  const parts = [];
  if (event.ctrlKey) parts.push('Ctrl');
  if (event.altKey) parts.push('Alt');
  if (event.shiftKey) parts.push('Shift');
  if (event.metaKey) parts.push('Cmd');
  const keyName = event.key === ' ' ? 'Space'
    : event.key === 'Escape' ? 'Esc'
    : event.key.length === 1 ? event.key.toUpperCase()
    : event.key;
  parts.push(keyName);
  return {
    code: event.code,
    label: parts.join(' + '),
    ctrlKey: Boolean(event.ctrlKey),
    altKey: Boolean(event.altKey),
    shiftKey: Boolean(event.shiftKey),
    metaKey: Boolean(event.metaKey)
  };
}
function shortcutSignature(binding) {
  if (!binding?.code) return '';
  return `${binding.code}|${Boolean(binding.ctrlKey)}|${Boolean(binding.altKey)}|${Boolean(binding.shiftKey)}|${Boolean(binding.metaKey)}`;
}
function panicKeyList(source = state) {
  const raw = [];
  if (Array.isArray(source?.panicKeys)) raw.push(...source.panicKeys);
  if (source?.panicKey && typeof source.panicKey === 'object' && source.panicKey.code) raw.push(source.panicKey);
  const seen = new Set();
  const list = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || !item.code) continue;
    const sig = shortcutSignature(item);
    if (!sig || seen.has(sig)) continue;
    seen.add(sig);
    list.push({...item});
  }
  return list;
}
function globalPanicKeyList(source = state) {
  const raw = Array.isArray(source?.globalPanicKeys) ? source.globalPanicKeys : [];
  const seen = new Set();
  const list = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || !item.code) continue;
    const sig = shortcutSignature(item);
    if (!sig || seen.has(sig)) continue;
    seen.add(sig);
    list.push({...item});
  }
  return list;
}
function isGlobalPanicBindingAllowed(binding) {
  if (!binding?.code) return false;
  const hasModifier = Boolean(binding.ctrlKey || binding.altKey || binding.shiftKey || binding.metaKey);
  const isFunctionKey = /^F([1-9]|1\d|2[0-4])$/.test(binding.code) || ['PrintScreen','ScrollLock','Pause'].includes(binding.code);
  return hasModifier || isFunctionKey;
}
function matchShortcut(event, binding) {
  if (!binding?.code || event.repeat) return false;
  return event.code === binding.code
    && Boolean(event.ctrlKey) === Boolean(binding.ctrlKey)
    && Boolean(event.metaKey) === Boolean(binding.metaKey)
    && Boolean(event.altKey) === Boolean(binding.altKey)
    && Boolean(event.shiftKey) === Boolean(binding.shiftKey);
}
function matchPanicShortcut(event) {
  return panicKeyList().some(binding => matchShortcut(event,binding));
}
const customShortcutActions = [
  {id:'repeat',group:'playback',ja:'リピート切替（オフ / 1曲 / 全曲）',en:'Cycle repeat (Off / Track / Queue)'},
  {id:'shuffle',group:'playback',ja:'シャッフル切替（オン / オフ）',en:'Toggle shuffle'},
  {id:'speedToggle',group:'playback',ja:'再生速度切替（1× ⇄ 前回の速度）',en:'Toggle speed (1× ⇄ last speed)'},
  {id:'speedDown',group:'playback',ja:'再生速度 -0.1×',en:'Speed -0.1×'},
  {id:'speedUp',group:'playback',ja:'再生速度 +0.1×',en:'Speed +0.1×'},
  {id:'previous',group:'playback',ja:'前の曲 / 動画へ',en:'Previous track'},
  {id:'next',group:'playback',ja:'次の曲 / 動画へ',en:'Next track'},
  {id:'stop',group:'playback',ja:'停止',en:'Stop playback'},
  {id:'seekBack10',group:'playback',ja:'10秒戻す',en:'Seek back 10s'},
  {id:'seekForward10',group:'playback',ja:'10秒送る',en:'Seek forward 10s'},
  {id:'volumeDown',group:'playback',ja:'音量 -5%',en:'Volume -5%'},
  {id:'volumeUp',group:'playback',ja:'音量 +5%',en:'Volume +5%'},
  {id:'muteToggle',group:'playback',ja:'ミュート切替',en:'Toggle mute'},
  {id:'abShortcut',group:'playback',ja:'A–Bリピート（A設定 → B設定 → 解除）',en:'A–B repeat (Set A → Set B → Clear)'},
  {id:'favoriteToggle',group:'playback',ja:'お気に入り登録 / 解除',en:'Toggle favorite'},
  {id:'clearCurrent',group:'playback',ja:'再生中の曲をクリア',en:'Clear current track'},
  {id:'bookmarkAdd',group:'playback',ja:'時刻付きメモ・しおりを追加',en:'Add timestamped bookmark'},
  {id:'replayLine',group:'playback',ja:'直前の字幕をスロー再生',en:'Replay previous subtitle line'},
  {id:'frameBack',group:'playback',ja:'コマ戻し（一時停止中）',en:'Step backward 1 frame (paused)'},
  {id:'frameForward',group:'playback',ja:'コマ送り（一時停止中）',en:'Step forward 1 frame (paused)'},
  {id:'tuningCycle',group:'sound',ja:'調律切替（オリジナル → 432Hz → 528Hz）',en:'Cycle tuning (Original → 432Hz → 528Hz)'},
  {id:'tuning432',group:'sound',ja:'調律 A4 = 432 Hz（再押下でオリジナル）',en:'Tuning A4 = 432 Hz (toggle)'},
  {id:'tuning528',group:'sound',ja:'調律 C5 = 528 Hz（再押下でオリジナル）',en:'Tuning C5 = 528 Hz (toggle)'},
  {id:'tuningOriginal',group:'sound',ja:'調律をオリジナルに戻す',en:'Reset tuning to Original'},
  {id:'outputProfileCycle',group:'sound',ja:'出力プロファイル切替（スピーカー / ヘッドホン / 夜間）',en:'Cycle output profile (Speaker / Headphones / Night)'},
  {id:'soundEnabled',group:'sound',ja:'音響エフェクト オン / オフ',en:'Toggle sound effects'},
  {id:'pureDirect',group:'sound',ja:'Pure Direct（エフェクトバイパス）切替',en:'Toggle Pure Direct'},
  {id:'peqToggle',group:'sound',ja:'パラメトリックEQ (PEQ) オン / オフ',en:'Toggle Parametric EQ (PEQ)'},
  {id:'upsampleCycle',group:'sound',ja:'整数倍アップサンプリング切替 (Off → 2× → 4×)',en:'Cycle integer upsampling (Off → 2× → 4×)'},
  {id:'digitalFilterCycle',group:'sound',ja:'デジタルフィルター特性切替',en:'Cycle digital filter mode'},
  {id:'bassMonoToggle',group:'sound',ja:'ベース・モノラル化 オン / オフ',en:'Toggle Bass Mono Maker'},
  {id:'multibandToggle',group:'sound',ja:'3バンド・マルチバンドダイナミクス オン / オフ',en:'Toggle 3-Band Multiband Dynamics'},
  {id:'hearingCalToggle',group:'sound',ja:'左右別・聴力キャリブレーション オン / オフ',en:'Toggle Hearing Calibration'},
  {id:'abCompareToggle',group:'sound',ja:'A/B 比較 切替',en:'Toggle A/B compare'},
  {id:'soundSubTabCycle',group:'sound',ja:'音響・調律サブタブ切替',en:'Cycle Sound & Tuning sub-tab'},
  {id:'gearProfileCycle',group:'sound',ja:'機器・環境プロファイル切替',en:'Cycle gear / environment profile'},
  {id:'varispeedToggle',group:'sound',ja:'Varispeed 調律モード切替（時間維持 ⇄ 純粋リサンプリング）',en:'Toggle Varispeed tuning mode'},
  {id:'resonatorToggle',group:'sound',ja:'倍音レゾネーター オン / オフ',en:'Toggle Harmonic Resonator'},
  {id:'imagerToggle',group:'sound',ja:'4帯域ステレオイメージャー オン / オフ',en:'Toggle 4-Band Stereo Imager'},
  {id:'targetLufsCycle',group:'sound',ja:'目標 LUFS オートレベラー切替',en:'Cycle Target LUFS Auto-Leveler'},
  {id:'effectReset',group:'sound',ja:'音響エフェクトをリセット（EQ維持）',en:'Reset audio effects (keep EQ)'},
  {id:'ambienceToggle',group:'sound',ja:'環境音マスター オン / オフ',en:'Toggle ambience master'},
  {id:'brainwaveToggle',group:'sound',ja:'脳波トーン オン / オフ',en:'Toggle brainwave tone'},
  {id:'smartSpeedToggle',group:'sound',ja:'無音を早送り（スマートスピード）切替',en:'Toggle Smart Speed'},
  {id:'normalizeToggle',group:'sound',ja:'音量正規化（ラウドネス）切替',en:'Toggle loudness normalization'},
  {id:'nightModeToggle',group:'sound',ja:'ナイトモード（音響）オン / オフ',en:'Toggle Night mode (sound)'},
  {id:'crossfeedToggle',group:'sound',ja:'クロスフィード オン / オフ',en:'Toggle Crossfeed'},
  {id:'crossfadeToggle',group:'sound',ja:'クロスフェード オン / オフ',en:'Toggle crossfade'},
  {id:'gaplessToggle',group:'sound',ja:'1× ギャップレス再生 オン / オフ',en:'Toggle 1× gapless playback'},
  {id:'autoDetectA4',group:'sound',ja:'音源ピッチ自動検出 (A4)',en:'Auto-detect track A4 pitch'},
  {id:'visualizerToggle',group:'sound',ja:'ビジュアライザー表示オン / オフ',en:'Toggle audio visualizer'},
  {id:'visualizerStyleCycle',group:'sound',ja:'ビジュアライザー種類を切替',en:'Cycle visualizer style'},
  {id:'subtitleToggle',group:'view',ja:'字幕の表示オン / オフ',en:'Toggle subtitles'},
  {id:'shadowingToggle',group:'view',ja:'シャドーイングモード切替',en:'Toggle shadowing mode'},
  {id:'miniToggle',group:'view',ja:'ミニプレイヤー切替',en:'Toggle mini player'},
  {id:'panelToggle',group:'view',ja:'右パネル切替（表示 → 画面いっぱい → 非表示）',en:'Cycle side panel (Open → Full → Hidden)'},
  {id:'panelFullToggle',group:'view',ja:'右パネル 画面いっぱい ⇄ 通常表示',en:'Toggle side panel full width'},
  {id:'fullscreenToggle',group:'view',ja:'全画面切替',en:'Toggle fullscreen'},
  {id:'pipToggle',group:'view',ja:'ピクチャー・イン・ピクチャー切替',en:'Toggle Picture-in-Picture'},
  {id:'screenshot',group:'view',ja:'スクリーンショット保存',en:'Save screenshot'},
  {id:'videoMirrorToggle',group:'view',ja:'映像の左右反転（ミラー）切替',en:'Toggle video mirror (flip)'},
  {id:'videoRotate90',group:'view',ja:'映像を90°回転',en:'Rotate video 90°'},
  {id:'videoReset',group:'view',ja:'映像補正をリセット',en:'Reset video adjustments'},
  {id:'mediaViewCycle',group:'view',ja:'メディア表示切替（ライブラリ / キュー / プレイリスト / 履歴）',en:'Cycle media view (Library / Queue / Playlists / History)'},
  {id:'tabMedia',group:'view',ja:'右パネル: メディアタブを開く',en:'Open Media tab'},
  {id:'tabAi',group:'view',ja:'右パネル: AI・検索タブを開く',en:'Open AI & Search tab'},
  {id:'tabAudio',group:'view',ja:'右パネル: 音響・調律タブを開く',en:'Open Sound & Tuning tab'},
  {id:'commandPalette',group:'view',ja:'コマンドパレットを開く',en:'Open command palette'},
  {id:'sleepQuick',group:'view',ja:'スリープタイマー開始 / 解除',en:'Start / cancel sleep timer'},
  {id:'modeVideo',group:'view',ja:'モード切替: 動画',en:'Switch mode: Video'},
  {id:'modeMusic',group:'view',ja:'モード切替: 音楽',en:'Switch mode: Music'},
  {id:'modeRelax',group:'view',ja:'モード切替: リラクゼーション',en:'Switch mode: Relaxation'},
  {id:'modeMeditation',group:'view',ja:'モード切替: 瞑想',en:'Switch mode: Meditation'},
  {id:'modeWorkout',group:'view',ja:'モード切替: 筋トレ',en:'Switch mode: Workout'}
];
function customShortcutList(actionId, source = state) {
  const raw = Array.isArray(source?.customShortcuts?.[actionId]) ? source.customShortcuts[actionId] : [];
  const seen = new Set();
  const list = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || !item.code) continue;
    const sig = shortcutSignature(item);
    if (!sig || seen.has(sig)) continue;
    seen.add(sig);
    list.push({...item});
  }
  return list;
}
function matchCustomShortcut(event, source = state) {
  for (const action of customShortcutActions) {
    if (customShortcutList(action.id,source).some(binding => matchShortcut(event,binding))) return action.id;
  }
  return '';
}
function toggleSpeedOneAndLast() {
  const currentRate = Number(value('fineSpeed')) || 1;
  let nextRate;
  if (Math.abs(currentRate - 1) >= .005) {
    state.lastNonOneSpeed = currentRate;
    nextRate = 1;
  } else {
    const saved = Number(state.lastNonOneSpeed);
    nextRate = Number.isFinite(saved) && Math.abs(saved - 1) >= .005 ? limit(saved,.25,3) : 1.5;
  }
  setSpeed(nextRate); rememberTrackSettings(); save();
  status(tr('再生速度: ','Speed: ') + nextRate + '×',1800);
}
async function applyTuningPreset(nextVal, {toggleOriginal = false} = {}) {
  const cur = String(value('tuning') || '0');
  const target = toggleOriginal && cur === String(nextVal) ? '0' : String(nextVal);
  write('tuning',target);
  if (await awakeAudio()) updateAudio();
  save();
  const label = target === '-31.77' ? 'A4 = 432 Hz' : target === '15.641287' ? 'C5 = 528 Hz' : tr('オリジナル','Original');
  status(tr('調律: ','Tuning: ') + label,1800);
}
function runCustomShortcut(actionId) {
  if (actionId === 'repeat') $('footerRepeat')?.click();
  else if (actionId === 'shuffle') { if (!$('footerShuffle')?.disabled) shuffleQueue(); }
  else if (actionId === 'speedToggle') toggleSpeedOneAndLast();
  else if (actionId === 'speedDown' || actionId === 'speedUp') {
    const nextRate = Number((limit(Number(value('fineSpeed'))+(actionId === 'speedUp' ? .1 : -.1),.25,3)).toFixed(2));
    setSpeed(nextRate); rememberTrackSettings(); save();
    status(tr('再生速度: ','Speed: ') + nextRate + '×',1600);
  } else if (actionId === 'previous') jump(-1);
  else if (actionId === 'next') jump(1);
  else if (actionId === 'stop') stop();
  else if (actionId === 'seekBack10' || actionId === 'seekForward10') {
    if (current && !current.youtube) seek(playbackTime() + (actionId === 'seekForward10' ? 10 : -10));
  } else if (actionId === 'volumeDown' || actionId === 'volumeUp') {
    write('volume',limit(Number(value('volume'))+(actionId === 'volumeUp' ? .05 : -.05),0,1));
    syncMixer(); updateAudio(); save();
  } else if (actionId === 'muteToggle') {
    const currentVol = Number(value('volume'));
    if (currentVol > 0) { state.mutedVolume = currentVol; write('volume',0); }
    else write('volume',state.mutedVolume || .75);
    syncMixer(); updateAudio(); save();
  } else if (actionId === 'abShortcut') actions.abShortcut?.();
  else if (actionId === 'tuningCycle') {
    const order = ['0','-31.77','15.641287'];
    const cur = String(value('tuning') || '0');
    applyTuningPreset(order[(order.indexOf(cur)+1)%order.length]);
  } else if (actionId === 'tuning432') applyTuningPreset('-31.77',{toggleOriginal:true});
  else if (actionId === 'tuning528') applyTuningPreset('15.641287',{toggleOriginal:true});
  else if (actionId === 'tuningOriginal') applyTuningPreset('0');
  else if (actionId === 'outputProfileCycle') {
    const profiles = ['speaker','headphones','night'];
    const activeBtn = document.querySelector('[data-profile][aria-pressed="true"]');
    const cur = activeBtn?.dataset.profile || 'speaker';
    applyOutputProfile(profiles[(profiles.indexOf(cur)+1)%profiles.length]);
  } else if (actionId === 'soundEnabled') {
    state.sound = OnigiriSound.settings({...state.sound,enabled:state.sound?.enabled === false});
    soundPanel.replace(state.sound);
    syncOutputProfile(); syncFavoriteButton(); syncVisualizerVisibility();
    updateAudio(); save();
    status(state.sound.enabled ? tr('音響エフェクト: オン','Sound effects: On') : tr('音響エフェクト: オフ','Sound effects: Off'),1800);
  } else if (actionId === 'pureDirect') {
    state.sound = OnigiriSound.settings({...state.sound,pureDirect:!state.sound?.pureDirect});
    soundPanel.replace(state.sound);
    syncOutputProfile(); syncFavoriteButton(); syncVisualizerVisibility();
    updateAudio(); save();
    status(state.sound.pureDirect ? tr('Pure Direct: オン','Pure Direct: On') : tr('Pure Direct: オフ','Pure Direct: Off'),1800);
  } else if (actionId === 'peqToggle') {
    state.sound = OnigiriSound.settings({...state.sound,peqEnabled:!state.sound?.peqEnabled});
    soundPanel.replace(state.sound); updateAudio(); save();
    status(state.sound.peqEnabled ? tr('PEQ: オン','PEQ: On') : tr('PEQ: オフ','PEQ: Off'),1800);
  } else if (actionId === 'upsampleCycle') {
    const order = ['off','2x','4x'];
    const next = order[(order.indexOf(state.sound?.upsampleFactor || 'off') + 1) % order.length];
    state.sound = OnigiriSound.settings({...state.sound,upsampleFactor:next});
    soundPanel.replace(state.sound); updateAudio(); save();
    status(tr('アップサンプリング: ','Upsampling: ') + next.toUpperCase(),1800);
  } else if (actionId === 'digitalFilterCycle') {
    const order = ['linear_sharp','linear_slow','min_phase','apodizing'];
    const next = order[(order.indexOf(state.sound?.digitalFilter || 'linear_sharp') + 1) % order.length];
    state.sound = OnigiriSound.settings({...state.sound,digitalFilter:next});
    soundPanel.replace(state.sound); updateAudio(); save();
    status(tr('デジタルフィルター: ','Digital filter: ') + next,1800);
  } else if (actionId === 'bassMonoToggle') {
    state.sound = OnigiriSound.settings({...state.sound,bassMonoEnabled:!state.sound?.bassMonoEnabled});
    soundPanel.replace(state.sound); updateAudio(); save();
    status(state.sound.bassMonoEnabled ? tr('ベース・モノラル化: オン','Bass Mono: On') : tr('ベース・モノラル化: オフ','Bass Mono: Off'),1800);
  } else if (actionId === 'multibandToggle') {
    state.sound = OnigiriSound.settings({...state.sound,multibandEnabled:!state.sound?.multibandEnabled});
    soundPanel.replace(state.sound); updateAudio(); save();
    status(state.sound.multibandEnabled ? tr('マルチバンド: オン','Multiband: On') : tr('マルチバンド: オフ','Multiband: Off'),1800);
  } else if (actionId === 'hearingCalToggle') {
    state.sound = OnigiriSound.settings({...state.sound,hearingCalEnabled:!state.sound?.hearingCalEnabled});
    soundPanel.replace(state.sound); updateAudio(); save();
    status(state.sound.hearingCalEnabled ? tr('聴力補正: オン','Hearing Cal: On') : tr('聴力補正: オフ','Hearing Cal: Off'),1800);
  } else if (actionId === 'abCompareToggle') {
    $('desktopSound')?.querySelector('.sound-ab-btn')?.click();
  } else if (actionId === 'soundSubTabCycle') {
    const btns = Array.from(document.querySelectorAll('#desktopSound .sound-subtabs button'));
    if (btns.length) {
      const curIdx = btns.findIndex(b => b.getAttribute('aria-current') === 'true');
      btns[(curIdx + 1) % btns.length].click();
    }
  } else if (actionId === 'gearProfileCycle') {
    const keys = Object.keys(state.gearSoundProfiles || {});
    if (!keys.length) { status(tr('保存された機器プロファイルがありません。','No saved gear profiles.'),1800); return; }
    const sel = $('desktopSound')?.querySelector('.sound-gear-bar select');
    const curIdx = sel ? keys.indexOf(sel.value) : -1;
    const nextName = keys[(curIdx + 1) % keys.length];
    state.sound = OnigiriSound.settings(state.gearSoundProfiles[nextName]?.sound || state.gearSoundProfiles[nextName]);
    soundPanel.replace(state.sound);
    soundPanel.setGearProfiles?.(state.gearSoundProfiles, nextName);
    syncOutputProfile(); updateAudio(); save();
    status(tr('機器プロファイル: ','Gear profile: ') + nextName, 1800);
  } else if (actionId === 'varispeedToggle') {
    const next = value('tuningMode') === 'preserve' ? 'varispeed' : 'preserve';
    write('tuningMode', next);
    updateAudio(); save();
    status(next === 'varispeed' ? tr('調律方式: Varispeed (純粋リサンプリング)','Tuning mode: Varispeed (pure resampling)') : tr('調律方式: 時間維持 (標準)','Tuning mode: Time-stretch'), 2000);
  } else if (actionId === 'resonatorToggle') {
    state.sound = OnigiriSound.settings({...state.sound,resonatorEnabled:!state.sound?.resonatorEnabled});
    soundPanel.replace(state.sound); updateAudio(); save();
    status(state.sound.resonatorEnabled ? tr('倍音レゾネーター: オン','Harmonic Resonator: On') : tr('倍音レゾネーター: オフ','Harmonic Resonator: Off'), 1800);
  } else if (actionId === 'imagerToggle') {
    state.sound = OnigiriSound.settings({...state.sound,imagerEnabled:!state.sound?.imagerEnabled});
    soundPanel.replace(state.sound); updateAudio(); save();
    status(state.sound.imagerEnabled ? tr('4帯域イメージャー: オン','4-Band Imager: On') : tr('4帯域イメージャー: オフ','4-Band Imager: Off'), 1800);
  } else if (actionId === 'targetLufsCycle') {
    const order = [0, -14, -16, -18, -23];
    const next = order[(order.indexOf(Number(state.sound?.targetLufs) || 0) + 1) % order.length];
    state.sound = OnigiriSound.settings({...state.sound,targetLufs:next});
    soundPanel.replace(state.sound); updateAudio(); save();
    status(next === 0 ? tr('目標 LUFS: オフ','Target LUFS: Off') : `Target LUFS: ${next} LUFS`, 1800);
  } else if (actionId === 'panelFullToggle') {
    state.drawerOpen = true;
    state.drawerFull = !state.drawerFull;
    renderMode(); save();
  } else if (actionId === 'effectReset') {
    state.sound = OnigiriSound.settings({...state.sound,...OnigiriSound.effectDefaults});
    soundPanel.replace(state.sound);
    syncOutputProfile(); syncFavoriteButton(); syncVisualizerVisibility();
    updateAudio(); save();
    status(tr('音響エフェクトをリセットしました。','Audio effects reset.'),1800);
  } else if (actionId === 'ambienceToggle') {
    const cur = Number(value('mixerMaster'));
    if (cur > 0) { state.mutedMixerMaster = cur; write('mixerMaster',0); }
    else write('mixerMaster',state.mutedMixerMaster || .7);
    syncMixer(); updateAmbience(); save();
    status(Number(value('mixerMaster')) > 0 ? tr('環境音: オン','Ambience: On') : tr('環境音: オフ','Ambience: Off'),1600);
  } else if (actionId === 'brainwaveToggle') {
    $('musicBrainwaveToggle')?.click();
  } else if (actionId === 'smartSpeedToggle') {
    const next = !Boolean(value('smartSpeed'));
    write('smartSpeed',next);
    smartBoosted = false; smartSilenceCount = 0; setSourceRate(); save();
    status(next ? tr('無音を早送り: オン','Smart Speed: On') : tr('無音を早送り: オフ','Smart Speed: Off'),1800);
  } else if (actionId === 'normalizeToggle') {
    const next = !Boolean(value('normalize'));
    write('normalize',next);
    updateAudio(); save();
    status(next ? tr('音量正規化: オン','Loudness normalization: On') : tr('音量正規化: オフ','Loudness normalization: Off'),1800);
  } else if (actionId === 'visualizerToggle') {
    $('toggleVisualizer')?.click();
  } else if (actionId === 'subtitleToggle') toggleSubtitles(!Boolean(value('subtitleTrack')));
  else if (actionId === 'shadowingToggle') {
    state.shadowingMode = !state.shadowingMode;
    if ($('shadowingMode')) $('shadowingMode').checked = state.shadowingMode;
    save();
    status(state.shadowingMode ? tr('シャドーイングを有効にしました。','Shadowing enabled.') : tr('シャドーイングを無効にしました。','Shadowing disabled.'),2200);
  } else if (actionId === 'miniToggle') $('mini')?.click();
  else if (actionId === 'panelToggle') actions.drawerToggle?.();
  else if (actionId === 'fullscreenToggle') api.fullscreen(!fullScreen).catch(error => status(error.message));
  else if (actionId === 'pipToggle') togglePip();
  else if (actionId === 'screenshot') takeScreenshot();
  else if (actionId === 'commandPalette') openCommandPalette();
  else if (['modeVideo','modeMusic','modeRelax','modeMeditation','modeWorkout'].includes(actionId)) {
    const map = {modeVideo:'video',modeMusic:'music',modeRelax:'relax',modeMeditation:'meditation',modeWorkout:'workout'};
    state.purpose = map[actionId];
    renderMode(); save();
  }
  else if (actionId === 'sleepQuick') {
    if (timer) {
      timer = null; $('sleepStatus').value = ''; sleepFactor = 1;
      updateAudio(); updateAmbience(); updateTone(); gapless?.schedule();
      if (!session) api.awake(false);
      status(tr('スリープタイマーを解除しました。','Sleep timer canceled.'),1800);
    } else {
      const mins = limit(Number(value('sleepMinutes')) || 15,.1,720);
      write('sleepMinutes',mins);
      timer = {end:Date.now()+mins*60000};
      api.awake(true); pollTimers();
      status(tr('スリープタイマーを開始しました（{mins}分）','Sleep timer started ({mins} min)',{mins}),1800);
    }
    save();
  } else if (actionId === 'favoriteToggle') {
    if (current) toggleFavorite(current.id);
  } else if (actionId === 'clearCurrent') {
    clearCurrent();
  } else if (actionId === 'bookmarkAdd') {
    addNote();
  } else if (actionId === 'replayLine') {
    replay();
  } else if (actionId === 'frameBack') {
    if (current && !current.youtube && media.paused) seek(media.currentTime - (1 / 30));
  } else if (actionId === 'frameForward') {
    if (current && !current.youtube && media.paused) seek(media.currentTime + (1 / 30));
  } else if (actionId === 'nightModeToggle') {
    state.sound = OnigiriSound.settings({...state.sound,nightMode:!state.sound?.nightMode});
    soundPanel.replace(state.sound); updateAudio(); save();
    status(state.sound.nightMode ? tr('ナイトモード: オン','Night mode: On') : tr('ナイトモード: オフ','Night mode: Off'),1800);
  } else if (actionId === 'crossfeedToggle') {
    const cur = Number(state.sound?.crossfeed) || 0;
    const next = cur > 0 ? 0 : (state.lastCrossfeed || 35);
    if (cur > 0) state.lastCrossfeed = cur;
    state.sound = OnigiriSound.settings({...state.sound,crossfeed:next});
    soundPanel.replace(state.sound); updateAudio(); save();
    status(next > 0 ? tr('クロスフィード: {val}%','Crossfeed: {val}%',{val:next}) : tr('クロスフィード: オフ','Crossfeed: Off'),1800);
  } else if (actionId === 'crossfadeToggle') {
    const cur = Number(state.crossfadeSeconds) || 0;
    const next = cur > 0 ? 0 : (state.lastCrossfadeSeconds || 4);
    if (cur > 0) state.lastCrossfadeSeconds = cur;
    state.crossfadeSeconds = next;
    if ($('crossfadeSeconds')) $('crossfadeSeconds').value = String(next);
    save();
    status(next > 0 ? tr('クロスフェード: {sec}秒','Crossfade: {sec}s',{sec:next}) : tr('クロスフェード: オフ','Crossfade: Off'),1800);
  } else if (actionId === 'gaplessToggle') {
    $('gaplessToggle')?.click();
  } else if (actionId === 'autoDetectA4') {
    $('detectA4Btn')?.click();
  } else if (actionId === 'visualizerStyleCycle') {
    const sel = $('musicVizStyle');
    if (sel?.options?.length) {
      sel.selectedIndex = (sel.selectedIndex + 1) % sel.options.length;
      sel.dispatchEvent(new Event('change'));
    }
  } else if (actionId === 'videoMirrorToggle') {
    $('videoMirror')?.click();
    status($('videoMirror')?.checked ? tr('映像左右反転: オン','Video mirror: On') : tr('映像左右反転: オフ','Video mirror: Off'),1600);
  } else if (actionId === 'videoRotate90') {
    $('videoRotate')?.click();
  } else if (actionId === 'videoReset') {
    $('videoReset')?.click();
    status(tr('映像補正をリセットしました。','Video adjustments reset.'),1600);
  } else if (actionId === 'mediaViewCycle') {
    const next = queueViews[(queueViews.indexOf(state.queueView) + 1) % queueViews.length];
    state.queueView = next;
    state.tab = 'queue';
    state.drawerOpen = true;
    renderMode(); save();
  } else if (actionId === 'tabMedia') {
    state.tab = 'queue'; state.drawerOpen = true; renderMode(); save();
  } else if (actionId === 'tabAi') {
    state.tab = 'ai'; state.drawerOpen = true; renderMode(); save();
  } else if (actionId === 'tabAudio') {
    state.tab = 'audio'; state.drawerOpen = true; renderMode(); save();
  }
}
function renderPanicOverlay() {
  clearInterval(panicClockTimer);
  panicClockTimer = null;
  const overlay = $('panicOverlay');
  const mode = state.panicDisplay || 'black';
  overlay.dataset.mode = mode;
  if (mode === 'clock') {
    const wrap = document.createElement('div');
    wrap.className = 'panic-clock';
    const timeEl = document.createElement('div');
    timeEl.className = 'panic-clock-time';
    const dateEl = document.createElement('div');
    dateEl.className = 'panic-clock-date';
    const updateClock = () => {
      const now = new Date();
      timeEl.textContent = now.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',second:'2-digit'});
      dateEl.textContent = now.toLocaleDateString([],{year:'numeric',month:'long',day:'numeric',weekday:'short'});
    };
    updateClock();
    panicClockTimer = setInterval(updateClock,1000);
    wrap.append(timeEl,dateEl);
    overlay.replaceChildren(wrap);
  } else if (mode === 'text') {
    const box = document.createElement('div');
    box.className = 'panic-text';
    box.textContent = state.panicText || tr('作業メモ','Work notes');
    overlay.replaceChildren(box);
  } else if (mode === 'image' && state.panicImage) {
    const img = document.createElement('img');
    img.className = 'panic-image';
    img.alt = '';
    img.src = state.panicImage;
    overlay.replaceChildren(img);
  } else if (mode === 'system' && api?.systemInfo) {
    const fmtB = bytes => {
      const n = Number(bytes) || 0;
      if (n <= 0) return '0 B';
      const units = ['B','KB','MB','GB','TB'];
      const exp = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
      return `${(n / 1024 ** exp).toFixed(exp >= 3 ? 1 : 0)} ${units[exp]}`;
    };
    const fmtUp = sec => {
      const s = Math.max(0, Math.floor(sec || 0));
      const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
      return d ? `${d}d ${h}h ${m}m` : `${h}h ${m}m`;
    };
    const makeCard = (label, bigText, pct, rows) => {
      const card = document.createElement('section');
      card.className = 'panic-sys-card';
      const top = document.createElement('div');
      top.className = 'panic-sys-card-top';
      const lbl = document.createElement('span');
      lbl.className = 'panic-sys-label';
      lbl.textContent = label;
      const big = document.createElement('span');
      big.className = 'panic-sys-big';
      big.textContent = bigText;
      top.append(lbl,big);
      card.append(top);
      if (pct !== null) {
        const bar = document.createElement('div');
        bar.className = 'panic-sys-bar';
        const fill = document.createElement('div');
        fill.className = 'panic-sys-fill';
        fill.style.width = `${Math.min(100,Math.max(0,pct)).toFixed(1)}%`;
        bar.append(fill);
        card.append(bar);
      }
      const dl = document.createElement('dl');
      dl.className = 'panic-sys-kv';
      for (const [k,v] of rows) {
        const dt = document.createElement('dt');
        dt.textContent = k;
        const dd = document.createElement('dd');
        dd.textContent = v;
        dl.append(dt,dd);
      }
      card.append(dl);
      return card;
    };
    const root = document.createElement('div');
    root.className = 'panic-sys';
    const head = document.createElement('div');
    head.className = 'panic-sys-head';
    const title = document.createElement('div');
    title.className = 'panic-sys-title';
    const dot = document.createElement('span');
    dot.className = 'panic-sys-dot';
    const titleText = document.createElement('span');
    titleText.textContent = 'SYSTEM TELEMETRY';
    title.append(dot,titleText);
    const meta = document.createElement('div');
    meta.className = 'panic-sys-meta';
    head.append(title,meta);
    const grid = document.createElement('div');
    grid.className = 'panic-sys-grid';
    root.append(head,grid);
    overlay.replaceChildren(root);
    const refresh = async () => {
      try {
        const info = await api.systemInfo();
        if (!panicActive || (state.panicDisplay || 'black') !== 'system') return;
        meta.textContent = `${info.os.type} ${info.os.release} · ${info.os.arch} · up ${fmtUp(info.os.uptimeSec)} · ${new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit',second:'2-digit'})}`;
        const memPct = info.memory.totalBytes > 0 ? (info.memory.usedBytes / info.memory.totalBytes) * 100 : 0;
        const diskPct = info.storage && info.storage.totalBytes > 0 ? (info.storage.usedBytes / info.storage.totalBytes) * 100 : 0;
        const gpuNames = (info.gpu?.devices || []).map(d => {
          const vendor = d.vendorString || (d.vendorId === 0x106b ? 'Apple' : d.vendorId === 0x10de ? 'NVIDIA' : d.vendorId === 0x1002 ? 'AMD' : d.vendorId === 0x8086 ? 'Intel' : '');
          const name = d.deviceString || (d.deviceId ? `0x${d.deviceId.toString(16)}` : 'GPU');
          return `${vendor ? vendor + ' ' : ''}${name}`.trim();
        });
        const load1 = info.cpu.loadAvg?.[0] ?? 0;
        const cpuLoadPct = info.cpu.cores > 0 ? Math.min(100,(load1 / info.cpu.cores) * 100) : 0;
        grid.replaceChildren(
          makeCard('CPU',`${info.cpu.cores} Cores`,cpuLoadPct,[
            [tr('モデル','Model'),info.cpu.model || '-'],
            [tr('ロード平均','Load Avg'),(info.cpu.loadAvg || []).map(n => n.toFixed(2)).join(' / ')],
            ...(info.cpu.speedMhz ? [[tr('クロック','Clock'),`${info.cpu.speedMhz} MHz`]] : [])
          ]),
          makeCard(tr('メモリー','MEMORY'),`${memPct.toFixed(0)}%`,memPct,[
            [tr('使用中 / 合計','Used / Total'),`${fmtB(info.memory.usedBytes)} / ${fmtB(info.memory.totalBytes)}`],
            [tr('空き容量','Free'),fmtB(info.memory.freeBytes)],
            ...(info.memory.swapTotalBytes > 0 ? [[tr('スワップ','Swap'),`${fmtB(info.memory.swapTotalBytes - info.memory.swapFreeBytes)} / ${fmtB(info.memory.swapTotalBytes)}`]] : [])
          ]),
          ...(info.storage ? [makeCard(tr('ストレージ','STORAGE'),`${diskPct.toFixed(0)}%`,diskPct,[
            [tr('ボリューム','Volume'),info.storage.path],
            [tr('使用中 / 合計','Used / Total'),`${fmtB(info.storage.usedBytes)} / ${fmtB(info.storage.totalBytes)}`],
            [tr('空き容量','Available'),fmtB(info.storage.availBytes)]
          ])] : []),
          makeCard('GPU & DISPLAY',`${info.display.width}×${info.display.height}`,null,[
            ['GPU',gpuNames.length ? gpuNames.join(' / ') : '-'],
            ['WebGL',info.gpu?.features?.webgl || '-'],
            [tr('スケール / 画面','Scale / Displays'),`@${info.display.scaleFactor}x · ${info.display.count}`]
          ])
        );
      } catch {}
    };
    refresh();
    panicClockTimer = setInterval(refresh,2000);
  } else {
    overlay.replaceChildren();
  }
}
function togglePanicMode() {
  if (!panicActive) {
    panicActive = true;
    panicReturnFocus = document.activeElement;
    hideTooltip();
    if (!playbackPaused()) pausePlayback();
    if (audio?.context?.state === 'running') audio.context.suspend().catch(() => {});
    renderPanicOverlay();
    $('panicOverlay').hidden = false;
    $('panicOverlay').focus();
    return;
  }
  panicActive = false;
  clearInterval(panicClockTimer);
  panicClockTimer = null;
  $('panicOverlay').hidden = true;
  $('panicOverlay').replaceChildren();
  if (audio?.context?.state === 'suspended') audio.context.resume().catch(() => {});
  if (current && !current.youtube && playbackPaused()) play();
  if (panicReturnFocus?.isConnected) panicReturnFocus.focus();
  panicReturnFocus = null;
}
function showShortcuts() {
  const list = [
    ['Space',tr('再生 / 一時停止','Play / Pause')],
    ['Cmd/Ctrl + K',tr('コマンドパレットを開く','Open command palette')],
    ['← / →',tr('5秒戻す / 送る','Seek -5s / +5s')],
    ['↑ / ↓',tr('音量を上げる / 下げる','Volume up / down')],
    ['M',tr('ミュート切替','Toggle mute')],
    ['F',tr('全画面切替','Toggle fullscreen')],
    ['[ / ]',tr('再生速度 -0.1× / +0.1×','Speed -0.1× / +0.1×')],
    ['R',tr('直前の字幕をスロー再生','Replay previous line slowly')],
    ['B',tr('クイックしおりを追加','Add quick bookmark')],
    ['P',tr('ピクチャー・イン・ピクチャー','Picture-in-Picture')],
    ['S',tr('スクリーンショット保存','Save screenshot')],
    [', / .',tr('コマ戻し / コマ送り','Step frame back / forward')],
    ...(panicKeyList().length ? [[panicKeyList().map(item => item.label || item.code).join(' / '), tr('強制退避（黒画面＋停止 / 復帰）','Panic hide (blackout & pause/resume)')]] : []),
    ...(globalPanicKeyList().length ? [[globalPanicKeyList().map(item => item.label || item.code).join(' / '), tr('グローバル退避（非アクティブ時も有効）','Global panic hide (works when inactive)')]] : []),
    ...customShortcutActions.flatMap(action => {
      const bound = customShortcutList(action.id);
      return bound.length ? [[bound.map(item => item.label || item.code).join(' / '), tr(action.ja,action.en)]] : [];
    }),
    ['?',tr('このショートカット一覧','Show shortcuts')]
  ];
  const grid = element('div',null,'shortcut-grid');
  for (const [key,label] of list) {
    const kbd = document.createElement('kbd');
    kbd.textContent = key;
    grid.append(kbd,element('span',label));
  }
  modal(tr('キーボードショートカット','Keyboard shortcuts'),grid);
}
let visualizerFrame = 0, visualizerRenderer, visualizerExpanded = false, visualizerHudTimer = null, visualizerHudHover = false, smartSamples, smartSilenceCount = 0, smartBoosted = false;
function visualizerStyle() {
  return OnigiriVisualizer.MODE_IDS.includes(state?.visualizerStyle) ? state.visualizerStyle : 'spectrum';
}
function renderVisualizerStyleOptions() {
  const style = visualizerStyle();
  for (const id of ['musicVizStyle','relaxVizStyle','meditationVizStyle','vizFsStyle']) {
    const sel = $(id);
    if (!sel) continue;
    sel.replaceChildren(...OnigiriVisualizer.MODES.map(m => new Option(tr(m.ja,m.en),m.id)));
    sel.value = style;
  }
}
function syncVisualizerHud() {
  if (!visualizerExpanded) return;
  if ($('vizFsTitle')) $('vizFsTitle').textContent = current ? itemName(current.id) : tr('オーディオビジュアライザー','Audio Visualizer');
  if ($('vizFsPlay')) $('vizFsPlay').textContent = playbackPaused() ? '▶' : '⏸';
  if ($('vizFsVolume') && Number($('vizFsVolume').value) !== Number(value('volume'))) $('vizFsVolume').value = value('volume');
}
function showVisualizerHud() {
  const overlay = $('visualizerFullscreen');
  if (!overlay || !visualizerExpanded) return;
  overlay.classList.add('hud-visible');
  clearTimeout(visualizerHudTimer);
  visualizerHudTimer = setTimeout(() => {
    if (!visualizerHudHover && !overlay.querySelector('#vizFsHud :focus')) {
      overlay.classList.remove('hud-visible');
    }
  }, 2400);
}
function sizeFullscreenVisualizer() {
  const canvas = $('fullscreenVisualizer');
  if (!canvas || !visualizerExpanded) return;
  canvas.width = Math.max(320, Math.round(window.innerWidth));
  canvas.height = Math.max(240, Math.round(window.innerHeight));
}
function toggleVisualizerFullscreen(force) {
  const next = typeof force === 'boolean' ? force : !visualizerExpanded;
  if (next && state?.visualizer === false) return;
  visualizerExpanded = next;
  const overlay = $('visualizerFullscreen');
  if (!overlay) return;
  overlay.hidden = !next;
  clearTimeout(visualizerHudTimer);
  if (next) {
    sizeFullscreenVisualizer();
    syncVisualizerHud();
    showVisualizerHud();
    overlay.focus();
    if (!visualizerFrame) drawVisualizer();
  } else {
    overlay.classList.remove('hud-visible');
    visualizerHudHover = false;
  }
}
function activeVisualizerCanvas() {
  if (visualizerExpanded) return $('fullscreenVisualizer');
  if (state?.purpose === 'music') return $('visualizer');
  if (state?.purpose === 'relax') return $('relaxVisualizer');
  if (state?.purpose === 'meditation') return $('meditationVisualizer');
  return null;
}
function syncVisualizerVisibility() {
  const show = Boolean(state?.visualizer !== false);
  for (const canvasId of ['visualizer','relaxVisualizer','meditationVisualizer']) {
    if ($(canvasId)) $(canvasId).hidden = !show;
  }
  for (const btnId of ['toggleVisualizer','relaxToggleVisualizer','meditationToggleVisualizer']) {
    if ($(btnId)) $(btnId).setAttribute('aria-pressed',String(show));
  }
  if (show) drawVisualizer();
}
function drawVisualizer() {
  const canvas = activeVisualizerCanvas();
  const localMediaPlaying = Boolean(current && !current.youtube && !playbackPaused());
  const toneOrAmbienceActive = Boolean(audio?.brainwave?.running || rampingScheduler?.status === 'running' || ambienceModes.some(m => Number(value(m+'Volume')) > 0) || session);
  const shouldDraw = Boolean(canvas && !canvas.hidden && audio?.analyser && (state?.purpose === 'music' || state?.purpose === 'relax' || state?.purpose === 'meditation') && (localMediaPlaying || toneOrAmbienceActive));
  if (!shouldDraw) {
    visualizerFrame = 0;
    for (const canvasId of ['visualizer','relaxVisualizer','meditationVisualizer']) {
      const c = $(canvasId);
      const ctx = c?.getContext('2d');
      if (ctx) ctx.clearRect(0,0,c.width,c.height);
    }
    return;
  }
  visualizerRenderer ||= new OnigiriVisualizer.VisualizerRenderer();
  const cs = getComputedStyle(document.documentElement);
  const bodyCs = getComputedStyle(document.body);
  visualizerRenderer.render(canvas, audio.analyser, visualizerStyle(), audio.context?.sampleRate || 48000, {
    accent: bodyCs.getPropertyValue('--accent').trim() || cs.getPropertyValue('--accent').trim() || '#a5adff',
    teal: bodyCs.getPropertyValue('--teal').trim() || cs.getPropertyValue('--teal').trim() || '#61daca',
    ink: bodyCs.getPropertyValue('--ink').trim() || '#f1f5f9',
    muted: bodyCs.getPropertyValue('--muted').trim() || '#94a3b8',
    line: bodyCs.getPropertyValue('--line').trim() || '#262e3d'
  });
  visualizerFrame = requestAnimationFrame(drawVisualizer);
}
function pollSmartSpeed() {
  if (!value('smartSpeed') || !current || current.youtube || playbackPaused() || replayRate || gapless?.active || !audio?.signalAnalyser) {
    if (smartBoosted) { smartBoosted = false; smartSilenceCount = 0; setSourceRate(); }
    return;
  }
  if (!smartSamples || smartSamples.length !== audio.signalAnalyser.fftSize) smartSamples = new Uint8Array(audio.signalAnalyser.fftSize);
  const samples = smartSamples;
  audio.signalAnalyser.getByteTimeDomainData(samples);
  let sum = 0;
  for (let i=0;i<samples.length;i++) { const v = (samples[i]-128)/128; sum += v*v; }
  const rms = Math.sqrt(sum/samples.length);
  if (rms < 0.008) {
    smartSilenceCount++;
    if (smartSilenceCount >= 2 && !smartBoosted) {
      smartBoosted = true;
      const base = limit(value('fineSpeed'),.25,3);
      media.playbackRate = Math.max(base,Math.min(3,base*1.75)) * (typeof tuningFactor === 'function' ? tuningFactor() : 1);
      if (typeof updateAudio === 'function') updateAudio();
    }
  } else {
    smartSilenceCount = 0;
    if (smartBoosted) { smartBoosted = false; if (typeof updateAudio === 'function') updateAudio(); else setSourceRate(); }
  }
}
function syncAttr(el, name, value) {
  if (el.getAttribute(name) !== value) el.setAttribute(name,value);
}
function updateTime() {
  const repeatMode = ['off','one','all'].includes(value('repeat')) ? value('repeat') : 'off';
  const repeatLabel = {off:tr('オフ','Off'),one:tr('1曲','Track'),all:tr('全曲','Queue')}[repeatMode];
  const repeatText = tr('リピート','Repeat')+' · '+repeatLabel;
  if ($('footerRepeatLabel').textContent !== repeatText) $('footerRepeatLabel').textContent = repeatText;
  if ($('footerRepeat').dataset.repeat !== repeatMode) $('footerRepeat').dataset.repeat = repeatMode;
  if ($('footerRepeatOne') && $('footerRepeatOne').hidden !== (repeatMode !== 'one')) $('footerRepeatOne').hidden = repeatMode !== 'one';
  syncAttr($('footerRepeat'),'aria-pressed',String(repeatMode !== 'off'));
  syncAttr($('footerRepeat'),'aria-label',repeatText);
  if ($('footerRepeat').dataset.tooltip !== repeatText) $('footerRepeat').dataset.tooltip = repeatText;
  const shuffleOn = Boolean(state.shuffle);
  const shuffleText = tr('シャッフル','Shuffle')+' · '+(shuffleOn ? tr('オン','On') : tr('オフ','Off'));
  if ($('footerShuffle')) {
    if ($('footerShuffleLabel') && $('footerShuffleLabel').textContent !== shuffleText) $('footerShuffleLabel').textContent = shuffleText;
    syncAttr($('footerShuffle'),'aria-pressed',String(shuffleOn));
    syncAttr($('footerShuffle'),'aria-label',shuffleText);
    if ($('footerShuffle').dataset.tooltip !== shuffleText) $('footerShuffle').dataset.tooltip = shuffleText;
  }
  if ($('shuffleQueue')) syncAttr($('shuffleQueue'),'aria-pressed',String(shuffleOn));
  const bookmarkAvailable = Boolean(current && !current.youtube);
  if ($('footerBookmark').disabled !== !bookmarkAvailable) $('footerBookmark').disabled = !bookmarkAvailable;
  if ($('quickBookmark').disabled !== !bookmarkAvailable) $('quickBookmark').disabled = !bookmarkAvailable;
  const bookmarkMessage = current?.youtube ? tr('YouTubeでは現在時刻を取得できません','YouTube current time is unavailable') : tr('時刻付きメモ','Timestamped note');
  syncAttr($('footerBookmark'),'aria-label',bookmarkMessage);
  if ($('footerBookmark').dataset.tooltip !== bookmarkMessage) $('footerBookmark').dataset.tooltip = bookmarkMessage;
  syncAttr($('quickBookmark'),'aria-label',bookmarkMessage);
  if ($('quickBookmark').dataset.tooltip !== bookmarkMessage) $('quickBookmark').dataset.tooltip = bookmarkMessage;
  const sleepText = timer ? $('sleepStatus').value : '';
  if ($('footerSleepStatus').textContent !== sleepText) $('footerSleepStatus').textContent = sleepText;
  const sleepPressed = String(Boolean(timer));
  syncAttr($('sleepButton'),'aria-pressed',sleepPressed);
  const available = Boolean(current && !current.youtube);
  const youtube = Boolean(current?.youtube);
  for (const id of ['seek','volume','speed','stop','play','seekBack10','seekForward10']) if ($(id) && $(id).disabled !== youtube) $(id).disabled = youtube;
  if ($('clearCurrent').disabled !== !current) $('clearCurrent').disabled = !current;
  updateStageTools();
  updateDesktopMediaSession();
  renderSeekMarkers();
  if (!visualizerFrame && state?.visualizer !== false && available && !playbackPaused()) drawVisualizer();
  pollSmartSpeed();
  const icon = playbackPaused() ? '▶' : '⏸';
  if ($('play').textContent !== icon) $('play').textContent = icon;
  const pressed = String(!playbackPaused());
  if ($('play').getAttribute('aria-pressed') !== pressed) $('play').setAttribute('aria-pressed',pressed);
  const position = clock(playbackTime()), duration = clock(playbackLength());
  if ($('position').value !== position) $('position').value = position;
  if ($('duration').value !== duration) $('duration').value = duration;
  const maximum = String(Number.isFinite(playbackLength()) ? playbackLength() : 1);
  if ($('seek').max !== maximum) $('seek').max = maximum;
  if (Number($('seek').value) !== playbackTime()) $('seek').value = playbackTime();
  const fill = (100*limit(playbackTime()/Number($('seek').max),0,1))+'%';
  if ($('seek').style.getPropertyValue('--fill') !== fill) $('seek').style.setProperty('--fill',fill);
  if (segment.length === 2 && playbackTime() >= segment[1]) seek(segment[0]);
  if (replayRate && playbackTime() >= replayRate.end) { replayRate = undefined; setSourceRate(); }
  pollCrossfade();
  showCaption();
  const now = Date.now();
  publishHostState(false,now);
  if (available && !playbackPaused() && now-lastPosition > 3500) { lastPosition = now; rememberPosition(); save(); }
}
function publishHostState(force = false, now = Date.now()) {
  if (!force && now - lastStatus <= 300) return;
  lastStatus = now;
  const available = Boolean(current && !current.youtube);
  const master = Number(value('mixerMaster'));
  const levels = ambienceModes.map(name => [name,state?.mixerMutes?.[name] ? 0 : Number(value(name+'Volume')) * master]);
  const [topMode,topVolume] = levels.reduce((best,entry) => entry[1] > best[1] ? entry : best,['off',0]);
  const ambience = topVolume > 0 ? topMode : 'off';
  const sleep = timer ? {active:true,remaining:Math.max(0,Math.ceil((timer.end-now)/1000)),waiting:Boolean(timer.waiting),finishTrack:Boolean(value('finishTrack'))} :
    {active:false,finishTrack:Boolean(value('finishTrack'))};
  const medRemaining = !session ? 0 :
    Math.max(0,Math.ceil(((session.pausedAt ? session.end - session.pausedAt : session.end - now))/1000));
  const workoutEntry = workoutSession?.plan?.entries?.[workoutSession.index];
  const workoutRemaining = !workoutSession ? 0 :
    workoutSession.announcing ? (workoutEntry?.[1] || 0) :
    workoutSession.pausedAt ? Math.max(0,Math.ceil((workoutSession.end - workoutSession.pausedAt)/1000)) :
    Math.max(0,Math.ceil((workoutSession.end - now)/1000));
  const currentPos = Number.isFinite(playbackTime()) ? playbackTime() : 0;
  const currentDur = Number.isFinite(playbackLength()) ? playbackLength() : 0;
  api.state({title:current ? itemName(current.id) : '',time:currentPos,duration:currentDur,
    currentId:current?.id,playing:available && !playbackPaused(),volume:Number(value('volume')),speed:Number(value('fineSpeed')),external:Boolean(current?.youtube),
    repeat:['off','one','all'].includes(value('repeat')) ? value('repeat') : 'off',
    shuffle:Boolean(state.shuffle),
    purpose:state.purpose,
    subtitle:{available:$('subtitleTrack').options.length > 1,enabled:Boolean(value('subtitleTrack')),label:$('subtitleTrack').selectedOptions[0]?.textContent || ''},
    tuning:value('tuning') === 'custom' ? 'custom' : Number(value('tuning')),
    tuningHz:Number(value('tuningHz') || 440),
    tuningSourceHz:Number(value('tuningSourceHz') || 440),
    tuningSemitones:Number(value('tuningSemitones') || 0),
    detectedA4:lastDetectedA4,
    signalPath:audio ? audio.getSignalPath({
      sourceRate:trackInfo.get(current?.id)?.audio?.[0]?.sampleRate || audio.context.sampleRate,
      deviceLabel:$('audioOutputDevice')?.selectedOptions?.[0]?.textContent || 'System default'
    }) : null,
    meters:audio ? audio.getMeters() : null,
    ambience,ambienceVolume:topVolume,sound:state.sound,gearSoundProfiles:state.gearSoundProfiles || {},sleep,
    meditation:session ? {active:true,paused:Boolean(session.pausedAt),remaining:medRemaining,phase:session.phase || '',name:session.name} : {active:false},
    workout:workoutSession ? {active:true,paused:Boolean(workoutSession.pausedAt && !workoutSession.announcing),announcing:Boolean(workoutSession.announcing),phase:workoutSession.announcing ? 'announcing' : (workoutSession.pausedAt ? 'paused' : 'exercise'),exercise:workoutEntry?.[0] || $('workoutExercise')?.textContent || '',remaining:workoutRemaining} : {active:false},
    index:state.index,queue:state.queue.map((id,idx) => ({id,index:idx,name:itemName(id)})),
    lists:state.lists.map((list,idx) => ({ids:list.ids,index:idx,name:list.name,count:list.ids.length}))}).catch(console.error);
}
function finishSleep() {
  timer = null;
  $('sleepStatus').value = '';
  stop();
  for (const id of mixerFields) write(id,0);
  if (rampingScheduler && rampingScheduler.status !== 'idle') rampingScheduler.reset();
  sleepFactor = 1;
  syncMixer();
  updateAmbience(.4);
  updateTone();
  updateAudio();
  if (!session && !workoutSession) api.awake(false);
  save();
}
function renderMeditationStats() {
  const stats = state?.meditationStats || {sessions:0,minutes:0};
  $('meditationStats').value = stats.sessions ?
    tr('完了: {count}回 · 累計 {min}分','Completed: {count} · Total {min} min',{count:stats.sessions,min:Math.round(stats.minutes)}) : '';
}
function meditationSettings() {
  return Object.fromEntries(meditationFields.map(id => [id,value(id)]));
}
function renderMeditationChoices() {
  const select = $('savedMeditationPresets');
  select.replaceChildren(new Option(tr('マイセッション','My sessions'),''));
  for (const preset of state.meditationPresets || []) select.append(new Option(preset.name,preset.id));
  const recent = state.meditationHistory?.[0];
  $('replayMeditation').hidden = !recent;
  if (recent) $('replayMeditation').textContent = tr('前回をもう一度','Repeat last session') + ' · ' + recent.name;
  const history = $('meditationHistory');
  history.replaceChildren();
  for (const entry of (state.meditationHistory || []).slice(0,5)) {
    const repeat = button(entry.name + ' · ' + new Date(entry.at).toLocaleDateString(state.language),() => {
      $('meditationPreset').value = 'custom';
      applyMeditationSettings(entry.settings);
      $('sessionStart').click();
    });
    repeat.disabled = Boolean(session);
    history.append(repeat);
  }
  const scene = $('meditationScene'), chosen = scene.value;
  scene.replaceChildren(new Option(tr('なし','No scene'),''));
  for (const [id,item] of Object.entries(builtInRelaxScenes)) scene.append(new Option(tr(item.name,item.en || item.name),id));
  for (const item of state.relaxScenes || []) scene.append(new Option(item.name,item.id));
  scene.value = [...scene.options].some(option => option.value === chosen) ? chosen : '';
}
function matchingMeditationPreset() {
  for (const [key, def] of Object.entries(meditationDefaults)) {
    const match = Object.entries(def).every(([id, expected]) => {
      const actual = value(id);
      return typeof expected === 'boolean' ? Boolean(actual) === expected
        : typeof expected === 'number' ? Math.abs(Number(actual) - expected) < 0.01
        : String(actual) === String(expected);
    });
    if (match && !value('meditationScene')) return key;
  }
  return 'custom';
}
function syncMeditationPresetSelect() {
  const sel = $('meditationPreset');
  if (sel) sel.value = matchingMeditationPreset();
}
function syncMeditationPhaseInputs() {
  const total = limit(value('meditationMinutes'), .1, 720);
  const guide = limit(value('meditationGuideMinutes'), 0, total);
  const closing = limit(value('meditationClosingMinutes'), 0, Math.max(0, total - guide));
  write('sessionMinutes', total);
  if (Math.abs(Number(value('meditationGuideMinutes')) - guide) > 1e-4) write('meditationGuideMinutes', guide);
  if (Math.abs(Number(value('meditationClosingMinutes')) - closing) > 1e-4) write('meditationClosingMinutes', closing);
  write('meditationGuideMinutesAdvanced', guide);
  write('meditationClosingMinutesAdvanced', closing);
  write('meditationStillMinutes', Math.round(Math.max(0, total - guide - closing) * 10) / 10);
}
function applyMeditationSettings(settings) {
  for (const id of meditationFields) if (Object.hasOwn(settings,id)) write(id,settings[id]);
  syncMeditationPhaseInputs();
  syncMeditationPresetSelect();
  syncCustomBreathing();
  pollTimers();
  save();
}
function renderMeditationSession() {
  $('sessionStart').hidden = Boolean(session);
  $('sessionPause').hidden = !session;
  $('sessionEnd').hidden = !session;
  $('sessionPause').textContent = session?.pausedAt ? tr('再開','Resume') : tr('一時停止','Pause');
  $('meditationTimeline').hidden = !session;
}
function applyBreathCircleVisual(circle, expansion, maxDelta = 0.14) {
  if (!circle) return;
  const clamped = Math.min(1, Math.max(0, Number(expansion) || 0));
  circle.style.setProperty('--breath-scale', (1 + clamped * maxDelta).toFixed(4));
  circle.style.setProperty('--breath-expand', clamped.toFixed(4));
}
function cancelBreathAnimation() {
  if (breathAnimFrame) {
    cancelAnimationFrame(breathAnimFrame);
    breathAnimFrame = 0;
  }
}
function endSession(completed = false) {
  const ending = session;
  if (!ending) return;
  cancelBreathAnimation();
  cancelGuideAudio();
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  if (completed && ending.sound === 'music' && !playbackPaused()) pausePlayback();
  session = null;
  applyBreathCircleVisual($('breathCircle'), 0);
  renderMeditationSession();
  $('meditationTimeline').textContent = '';
  sleepFactor = 1;
  if (completed) {
    state.meditationStats ||= {sessions:0,minutes:0};
    state.meditationStats.sessions++;
    state.meditationStats.minutes += ending.duration/60000;
    renderMeditationStats();
  }
  state.meditationHistory ||= [];
  state.meditationHistory.unshift({name:ending.name,settings:ending.settings,completed,at:Date.now()});
  state.meditationHistory = state.meditationHistory.slice(0,20);
  renderMeditationChoices();
  save();
  const ring = completed && ending.endBell;
  if (ring) sound(value('bellTone') ? Number(value('toneFrequency')) : 660,1.6);
  updateAudio();
  updateAmbience(.35);
  if (ending.rampingSynced && rampingScheduler && rampingScheduler.status !== 'idle') rampingScheduler.reset();
  updateTone();
  pollTimers();
  if (!timer) api.awake(false);
}
const breathingPatterns = new Map([
  ['equal', [['inhale', 4], ['exhale', 4]]],
  ['short', [['inhale', 3], ['exhale', 3]]],
  ['longExhale', [['inhale', 4], ['exhale', 6]]],
  ['slow', [['inhale', 5], ['exhale', 5]]],
  ['box', [['inhale', 4], ['holdIn', 4], ['exhale', 4], ['holdOut', 4]]],
  ['relax', [['inhale', 4], ['holdIn', 7], ['exhale', 8]]],
  ['longBox', [['inhale', 5], ['holdIn', 5], ['exhale', 5], ['holdOut', 5]]],
  ['longExhaleWithHolds', [['inhale', 4], ['holdIn', 2], ['exhale', 8], ['holdOut', 2]]]
]);
function breathingSeconds(id) {
  const input = $(id);
  const seconds = Number.isFinite(input.valueAsNumber) ? input.valueAsNumber : Number(input.defaultValue);
  return limit(Math.round(seconds), Number(input.min), Number(input.max));
}
function syncCustomBreathing() {
  $('customBreathing').hidden = value('breathingPattern') !== 'custom';
}
function computeBreathingState(rawPhases, elapsedMs) {
  const activePhases = (Array.isArray(rawPhases) ? rawPhases : []).filter(([, seconds]) => Number(seconds) > 0);
  const phases = activePhases.length ? activePhases : [['inhale', 4], ['exhale', 4]];
  const cycleSeconds = phases.reduce((total, [, seconds]) => total + Number(seconds), 0) || 8;
  let remaining = (Math.max(0, Number(elapsedMs) || 0) / 1000) % cycleSeconds;
  let chosen = phases[phases.length - 1];
  for (const entry of phases) {
    if (remaining < entry[1]) { chosen = entry; break; }
    remaining -= entry[1];
  }
  const [phase, duration] = chosen;
  const phaseElapsed = Math.min(duration, Math.max(0, remaining));
  const progress = duration > 0 ? Math.min(1, Math.max(0, phaseElapsed / duration)) : 0;
  const remainSec = Math.max(1, Math.ceil(duration - phaseElapsed - 1e-6));
  const expansion = phase === 'inhale' ? (0.5 - 0.5 * Math.cos(Math.PI * progress))
    : phase === 'holdIn' ? 1
    : phase === 'exhale' ? (0.5 + 0.5 * Math.cos(Math.PI * progress))
    : 0;
  return {phase, phaseElapsed, phaseDuration: duration, remainSec, progress, expansion, cycleSeconds};
}
function activeBreathingPhases() {
  const pattern = value('breathingPattern');
  return pattern === 'custom'
    ? customBreathingFields.map(([id, phase]) => [phase, breathingSeconds(id)]).filter(([, s]) => s > 0)
    : breathingPatterns.get(pattern) ?? breathingPatterns.get('equal');
}
function breathingState(elapsedMs) {
  return computeBreathingState(activeBreathingPhases(), elapsedMs);
}
function breathingPhase(elapsedMs) {
  return breathingState(elapsedMs).phase;
}
function isSessionGuidedAt(activeSession, elapsedMs, remainingMs) {
  if (!activeSession || !value('breathing')) return false;
  return elapsedMs < activeSession.guide || (activeSession.closing > 0 && remainingMs <= activeSession.closing);
}
function stepBreathAnimation() {
  breathAnimFrame = 0;
  if (!session || session.pausedAt) return;
  const now = Date.now();
  if (now >= session.end) {
    pollTimers(now);
    return;
  }
  const elapsed = now - session.start;
  const remaining = session.end - now;
  const guided = isSessionGuidedAt(session, elapsed, remaining);
  if (guided) {
    const bState = breathingState(elapsed);
    applyBreathCircleVisual($('breathCircle'), bState.expansion);
    if (bState.phase !== session.phase || bState.remainSec !== session.lastRemainSec) {
      pollTimers(now);
    }
  } else {
    applyBreathCircleVisual($('breathCircle'), 0);
    if (session.phase !== '') pollTimers(now);
  }
  if (session && !session.pausedAt) breathAnimFrame = requestAnimationFrame(stepBreathAnimation);
}
function ensureBreathAnimation() {
  if (session && !session.pausedAt && !breathAnimFrame) {
    breathAnimFrame = requestAnimationFrame(stepBreathAnimation);
  } else if ((!session || session.pausedAt) && breathAnimFrame) {
    cancelBreathAnimation();
  }
}
function syncLiveMeditationSession(changedId) {
  if (!session) return;
  if (changedId === 'sessionSound') {
    const prevSound = session.sound;
    session.sound = value('sessionSound');
    if (session.sound === 'music' && !session.pausedAt) play();
    else if (prevSound === 'music' && session.sound !== 'music') pausePlayback();
    updateAmbience();
  } else if (changedId === 'meditationScene') {
    const scene = builtInRelaxScenes[value('meditationScene')] || state.relaxScenes.find(item => item.id === value('meditationScene'));
    session.levels = scene?.levels || null;
    updateAmbience();
    updateTone();
  } else if (changedId === 'meditationGuideMinutes' || changedId === 'meditationClosingMinutes') {
    session.guide = limit(value('meditationGuideMinutes'), 0, 720) * 60000;
    session.closing = limit(value('meditationClosingMinutes'), 0, 720) * 60000;
    session.fullGuide = session.guide >= session.duration - 500 && session.closing === 0;
  } else if (changedId === 'meditationFade') {
    session.fade = limit(value('meditationFade'), 0, 120);
  } else if (changedId === 'meditationEndBell') {
    session.endBell = Boolean(value('meditationEndBell'));
  } else if (changedId === 'bellMinutes') {
    session.interval = limit(value('bellMinutes'), 0, 720) * 60000;
    session.next = session.interval > 0 ? Date.now() + session.interval : Infinity;
  } else if (changedId === 'meditationRampingSync') {
    const wantSync = Boolean(value('meditationRampingSync') && rampingScheduler);
    if (wantSync && !session.rampingSynced) {
      session.rampingSynced = true;
      if (rampingScheduler.status === 'idle' && audio?.brainwave) {
        rampingScheduler.engine = audio.brainwave;
        const gainLevel = Math.min(OnigiriBrainwave.MAX_SAFE_GAIN, Math.max(.08, Number(value('toneVolume')) * Number(value('mixerMaster')) * .5));
        rampingScheduler.start(gainLevel);
        if (session.pausedAt) rampingScheduler.pause();
      }
    } else if (!wantSync && session.rampingSynced) {
      session.rampingSynced = false;
      if (rampingScheduler && rampingScheduler.status !== 'idle') rampingScheduler.reset();
      updateTone();
    }
  }
  session.settings = meditationSettings();
  pollTimers();
}
function breathPhaseLabel(phase) {
  if (phase === 'inhale') return tr('吸う','Breathe in');
  if (phase === 'hold' || phase === 'holdIn' || phase === 'holdOut') return tr('止める','Hold');
  return tr('吐く','Breathe out');
}
function pollTimers(now = Date.now()) {
  pollWorkout();
  let timerFactor = 1;
  if (timer) {
    const remaining = Math.max(0,(timer.end-now)/1000);
    $('sleepStatus').value = timer.waiting ? tr('曲の終了待ち','Waiting for track to finish') : clock(remaining);
    if (remaining === 0 && value('finishTrack') && !playbackPaused() && !current?.youtube) { timer.waiting = true; gapless?.schedule(); }
    else if (remaining === 0) { finishSleep(); timerFactor = 1; }
    else if (!value('finishTrack')) {
      const fadeSeconds = limit(value('sleepFadeSeconds'),0,120);
      timerFactor = fadeSeconds > 0 ? Math.min(1,remaining/fadeSeconds) : 1;
    }
  }
  let sessionFactor = 1;
  if (session && !session.pausedAt) {
    const fadeStart = session.end - session.fade*1000;
    sessionFactor = session.fade && now >= fadeStart ? Math.max(0,(session.end-now)/(session.fade*1000)) : 1;
  }
  const nextFactor = Math.min(timerFactor, sessionFactor);
  if (Math.abs(nextFactor - sleepFactor) > 1e-4) {
    sleepFactor = nextFactor;
    updateAudio();
    updateAmbience();
    updateTone();
  }
  if (session) {
    if (session.pausedAt) {
      ensureBreathAnimation();
      const pausedElapsed = Math.max(0, session.pausedAt - session.start);
      const pausedRemaining = Math.max(0, session.end - session.pausedAt);
      const pausedGuided = isSessionGuidedAt(session, pausedElapsed, pausedRemaining);
      applyBreathCircleVisual($('breathCircle'), pausedGuided ? breathingState(pausedElapsed).expansion : 0);
      $('breathCircle').dataset.phase = 'paused';
      $('breath').hidden = false;
      const pausedLabel = tr('一時停止中','Paused');
      if ($('breath').textContent !== pausedLabel) $('breath').textContent = pausedLabel;
      if ($('meditationTimeline').textContent !== pausedLabel) $('meditationTimeline').textContent = pausedLabel;
      const pausedClock = clock(pausedRemaining / 1000);
      if ($('sessionStatus').value !== pausedClock) $('sessionStatus').value = pausedClock;
      return;
    }
    if (now >= session.end) return endSession(true);
    if (session.interval && now >= session.next && session.end - now > 1000) {
      session.next += (Math.floor((now-session.next)/session.interval)+1)*session.interval;
      sound(value('bellTone') ? Number(value('toneFrequency')) : 660,1.2);
    }
  }
  const elapsed = session ? now-session.start : 0;
  const remaining = session ? session.end-now : 0;
  const guided = isSessionGuidedAt(session, elapsed, remaining);
  const bState = guided ? breathingState(elapsed) : null;
  const phase = bState ? bState.phase : '';
  if (session && phase && phase !== session.phase) {
    const skipStartBellOverlap = Boolean(session.justRangStartBell);
    session.justRangStartBell = false;
    if (value('breathingCueSound') && !skipStartBellOverlap) {
      const cueHz = phase === 'inhale' ? 660 : phase === 'exhale' ? 440 : 528;
      sound(cueHz, .12);
    }
    if (value('breathingVoice')) speakGuidance(breathPhaseLabel(phase));
  } else if (session) {
    session.justRangStartBell = false;
  }
  if (session) {
    session.phase = phase;
    session.lastRemainSec = bState ? bState.remainSec : 0;
    const isClosing = guided && elapsed >= session.guide && session.closing > 0 && remaining <= session.closing;
    $('meditationTimeline').textContent = !guided ? tr('静坐','Stillness')
      : isClosing ? tr('終了ガイド','Closing guide')
      : tr('呼吸ガイド','Breathing guide');
  }
  applyBreathCircleVisual($('breathCircle'), bState ? bState.expansion : 0);
  $('breathCircle').dataset.phase = phase;
  $('breath').hidden = false;
  const instruction = session && !guided ? tr('静坐','Stillness')
    : !guided ? tr('準備完了','Ready')
    : `${breathPhaseLabel(phase)} · ${bState.remainSec}`;
  if ($('breath').textContent !== instruction) $('breath').textContent = instruction;
  const countdown = clock(session ? (session.end-now)/1000 : limit(value('sessionMinutes'),.1,720)*60);
  if ($('sessionStatus').value !== countdown) $('sessionStatus').value = countdown;
  ensureBreathAnimation();
}
const youtubeHosts = new Set(['www.youtube.com','youtube.com','m.youtube.com','music.youtube.com','gaming.youtube.com','youtu.be','www.youtu.be','y2u.be','www.youtube-nocookie.com','youtube-nocookie.com']);
const shortenerHosts = new Set(['bit.ly','j.mp','t.co','tinyurl.com','x.gd','is.gd','v.gd','goo.gl','maps.app.goo.gl','ow.ly','buff.ly','rebrand.ly','cutt.ly','rb.gy','shorturl.at','s.id','tiny.cc','bl.ink','lnkd.in','aka.ms','amzn.to','ift.tt','dlvr.it','trib.al','clck.ru','u.to','qr.ae','t.ly','kutt.it','rotf.lol','vt.tiktok.com','vm.tiktok.com','fb.watch','nico.ms','dai.ly','spoti.fi','apple.co']);
function normalizeInputUrl(raw) {
  let text = String(raw || '').replace(/[\u200B-\u200D\uFEFF\u00AD\u2060]/g,'').trim().replace(/^<|>$/g,'').replace(/[.,;:!)\]}」』）】、。]+$/g,'');
  if (!text) return '';
  if (/^\/\//.test(text)) text = 'https:' + text;
  else if (!/^[a-zA-Z][a-zA-Z\d+.-]*:\/\//.test(text)) text = 'https://' + text;
  return text;
}
function unwrapRedirectorUrl(url) {
  let current = url;
  for (let i = 0; i < 3; i++) {
    const host = current.hostname.toLowerCase();
    const isGoogle = /(?:^|\.)google\.[a-z.]+$/.test(host) && current.pathname === '/url';
    const isFb = (host === 'l.facebook.com' || host === 'lm.facebook.com' || host === 'l.instagram.com');
    const isYtRedirect = youtubeHosts.has(host) && current.pathname === '/redirect';
    const target = isGoogle ? (current.searchParams.get('q') || current.searchParams.get('url'))
      : isFb ? current.searchParams.get('u')
      : isYtRedirect ? current.searchParams.get('q') : null;
    if (!target) break;
    try { current = new URL(target,current); } catch { break; }
  }
  return current;
}
function parseYouTubeId(url) {
  const host = url.hostname.toLowerCase();
  if (!youtubeHosts.has(host)) return null;
  if (url.pathname === '/attribution_link' && url.searchParams.get('u')) {
    try { return parseYouTubeId(new URL(url.searchParams.get('u'),'https://www.youtube.com')); } catch {}
  }
  const paramId = url.searchParams.get('v') || url.searchParams.get('vi');
  if (paramId && /^[\w-]{11}$/.test(paramId)) return paramId;
  const segments = url.pathname.split('/').filter(Boolean);
  if (host === 'youtu.be' || host === 'www.youtu.be' || host === 'y2u.be') {
    return /^[\w-]{11}$/.test(segments[0] || '') ? segments[0] : null;
  }
  const pathMatch = /^\/(?:shorts|live|embed|v|e|watch)\/([\w-]{11})(?:\/|$)/.exec(url.pathname);
  if (pathMatch) return pathMatch[1];
  const last = segments.at(-1) || '';
  return /^[\w-]{11}$/.test(last) ? last : null;
}
function isShortenerUrl(raw) {
  try {
    const normalized = normalizeInputUrl(raw);
    if (!normalized) return false;
    const url = new URL(normalized);
    if (!['http:','https:'].includes(url.protocol) || !url.hostname.includes('.') || url.username || url.password) return false;
    const host = url.hostname.toLowerCase().replace(/^www\./,'');
    return shortenerHosts.has(host);
  } catch { return false; }
}
function playUrl(value) {
  try {
    const normalized = normalizeInputUrl(value);
    if (!normalized) return false;
    const url = unwrapRedirectorUrl(new URL(normalized));
    if (!['http:','https:'].includes(url.protocol) || !url.hostname.includes('.') || url.username || url.password) throw Error();
    const isYouTube = youtubeHosts.has(url.hostname.toLowerCase());
    if (!isYouTube && url.protocol !== 'https:') throw Error();
    const youtube = isYouTube ? parseYouTubeId(url) : null;
    if (isYouTube && !youtube) throw Error();
    const item = youtube ? {id:'yt-'+youtube,name:'YouTube · '+youtube,youtube}
      : {id:'url-'+crypto.randomUUID(),name:decodeURIComponent(url.pathname.split('/').filter(Boolean).at(-1) || '') || url.hostname,url:url.href};
    state.external = {...state.external,[item.id]:item};
    if (youtube && state.purpose !== 'video') { state.purpose = 'video'; renderMode(); }
    enqueue([item],true);
    return true;
  } catch { return false; }
}
async function playUrlSmart(value) {
  const normalized = normalizeInputUrl(value);
  if (!normalized) return false;
  let parsed;
  try {
    parsed = unwrapRedirectorUrl(new URL(normalized));
    if (!['http:','https:'].includes(parsed.protocol) || !parsed.hostname.includes('.') || parsed.username || parsed.password) return false;
  } catch { return false; }
  const isYt = youtubeHosts.has(parsed.hostname.toLowerCase());
  const shortener = isShortenerUrl(parsed.href);
  if (isYt && parseYouTubeId(parsed)) return playUrl(parsed.href);
  if (!shortener && parsed.protocol !== 'https:') return false;
  const hasMediaExt = /\.(?:mp4|m4v|mov|webm|ogv|mp3|wav|ogg|opus|flac|m4a|aac|mkv|avi|wmv|ts|mpg|mpeg|m3u8)$/i.test(parsed.pathname);
  if ((shortener || isYt || !hasMediaExt) && api.resolveUrl) {
    status(tr('URLを確認・展開しています…','Resolving URL…'));
    try {
      const resolved = await api.resolveUrl(parsed.href);
      if (resolved && playUrl(resolved)) return true;
    } catch {}
    if (shortener || isYt) return false;
  }
  return playUrl(parsed.href);
}
function extractClipboardUrl(text) {
  const raw = String(text || '').replace(/[\u200B-\u200D\uFEFF\u00AD\u2060]/g,'').trim();
  if (!raw) return '';
  const shortPattern = [...shortenerHosts].map(h => h.replace(/\./g,'\\.')).join('|');
  const re = new RegExp(`https?:\\/\\/[^\\s<>"'」』）)】\\]]+|(?:[\\w-]+\\.)?(?:youtube\\.com|youtu\\.be|y2u\\.be|youtube-nocookie\\.com|${shortPattern})\\/[^\\s<>"'」』）)】\\]]+|[a-z0-9-]+(?:\\.[a-z0-9-]+)+\\/[^\\s<>"'」』）)】\\]]+`,'i');
  const match = raw.match(re);
  const candidate = match ? match[0] : raw.split(/\s+/)[0];
  return candidate.replace(/[.,;:!)\]}」』）】、。]+$/g,'');
}
async function playClipboardUrl() {
  let text = '';
  try { text = api.readClipboard ? String(await api.readClipboard() || '') : ''; } catch {}
  let candidate = extractClipboardUrl(text);
  if (candidate && await playUrlSmart(candidate)) {
    status(tr('クリップボードのURLを再生しました。','Playing URL from clipboard.'),2200);
    return true;
  }
  if (navigator.clipboard?.readText) {
    try {
      const webText = String(await navigator.clipboard.readText() || '');
      const webCandidate = extractClipboardUrl(webText);
      if (webCandidate && webCandidate !== candidate && await playUrlSmart(webCandidate)) {
        status(tr('クリップボードのURLを再生しました。','Playing URL from clipboard.'),2200);
        return true;
      }
    } catch {}
  }
  status(tr('クリップボードに有効なYouTubeまたはHTTPSのURLが見つかりませんでした。','No valid YouTube or HTTPS URL found in clipboard.'),3200);
  return false;
}
async function openUrl() {
  const input = textInput('text');
  input.inputMode = 'url';
  input.required = true;
  input.placeholder = 'youtube.com/... / youtu.be/... / bit.ly/... / https://…';
  const wrap = element('div',null,'settings-pane');
  const clipBtn = button(tr('📋 クリップボードのURLをすぐ再生','📋 Play from clipboard'),async () => {
    $('modal').close('cancel');
    await playClipboardUrl();
  });
  wrap.append(labelled(tr('YouTube・短縮URLまたはHTTPSメディアのURL（https:// 省略可）','YouTube, shortened URL, or HTTPS media URL (https:// optional)'),input),clipBtn);
  if (!await modal(tr('URLを開く','Open URL'),wrap)) return;
  if (!await playUrlSmart(input.value)) status(tr('有効なHTTPSメディアURLまたはYouTube・短縮URLを入力してください。','Enter a valid HTTPS media, YouTube, or shortened URL.'));
}
async function openDlna() {
  const wrap = element('div', null, 'settings-pane');
  const topRow = element('div', null, 'row');
  const serverSelect = document.createElement('select');
  serverSelect.style.flex = '1';
  const rescanBtn = button(tr('再検索', 'Rescan'), () => scanServers());
  const upBtn = button(tr('上へ', 'Up'), () => {
    if (stack.length > 1) { stack.pop(); loadFolder(stack[stack.length - 1]); }
  });
  upBtn.disabled = true;
  topRow.append(serverSelect, rescanBtn, upBtn);

  const info = element('div', null, 'path-breadcrumbs');
  info.textContent = tr('LAN内のDLNA / UPnPサーバーを検索中…', 'Searching for DLNA / UPnP servers on LAN…');
  const listEl = document.createElement('ul');
  listEl.className = 'items';
  listEl.style.maxHeight = '280px';
  listEl.style.overflow = 'auto';

  const actionRow = element('div', null, 'row');
  const addAllBtn = button(tr('このフォルダをすべて追加', 'Add all in folder'), async () => {
    if (!currentItems.length || !activeServer) return;
    const added = await api.dlnaAdd({ items: currentItems, serverName: activeServer.name });
    if (added?.length) addFilesToLibrary(added);
    $('modal').close('cancel');
  });
  addAllBtn.disabled = true;
  actionRow.append(addAllBtn);
  wrap.append(topRow, info, listEl, actionRow);

  let servers = [];
  let activeServer = null;
  let stack = [{ id: '0', title: 'Root' }];
  let currentItems = [];
  const selectedUrls = new Set();

  const renderBreadcrumbs = (container, prefix, stackList, count, onSelect) => {
    container.replaceChildren();
    if (prefix) container.append(element('span', `${prefix} · `));
    stackList.forEach((node, idx) => {
      if (idx > 0) container.append(element('span', '/'));
      const isLast = idx === stackList.length - 1;
      const crumb = button(node.title, () => {
        if (!isLast) onSelect(idx);
      }, 'crumb-btn');
      crumb.type = 'button';
      if (isLast) crumb.setAttribute('aria-current', 'location');
      container.append(crumb);
    });
    if (Number.isFinite(count)) container.append(element('span', ` (${count})`));
  };

  const renderFolder = ({ containers = [], items = [] }) => {
    currentItems = items;
    upBtn.disabled = stack.length <= 1;
    addAllBtn.disabled = !items.length;
    listEl.replaceChildren();
    renderBreadcrumbs(info, activeServer?.name || 'DLNA', stack, containers.length + items.length, idx => {
      stack = stack.slice(0, idx + 1);
      loadFolder(stack[idx]);
    });
    for (const c of containers) {
      const li = document.createElement('li');
      const btn = button(`📁 ${c.title}`, () => {
        stack.push({ id: c.id, title: c.title });
        loadFolder(stack[stack.length - 1]);
      });
      btn.style.width = '100%';
      btn.style.textAlign = 'left';
      li.append(btn);
      listEl.append(li);
    }
    for (const item of items) {
      const li = document.createElement('li');
      const row = element('div', null, 'row');
      row.style.width = '100%';
      row.style.justifyContent = 'space-between';
      const checkLabel = element('label', null, 'row');
      checkLabel.style.flex = '1';
      checkLabel.style.minWidth = '0';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = selectedUrls.has(item.url);
      cb.onchange = () => {
        if (cb.checked) selectedUrls.add(item.url);
        else selectedUrls.delete(item.url);
      };
      const labelSpan = element('span', `${item.mediaType === 'video' ? '🎬' : '🎵'} ${item.title}`);
      labelSpan.style.flex = '1';
      checkLabel.append(cb, labelSpan);
      const playNow = button(tr('再生', 'Play'), async e => {
        e.preventDefault();
        e.stopPropagation();
        playNow.disabled = true;
        try {
          const added = await api.dlnaAdd({ items: [item], serverName: activeServer?.name || 'DLNA' });
          $('modal').close('cancel');
          if (added?.length) await enqueue(added, true);
        } finally {
          playNow.disabled = false;
        }
      });
      playNow.type = 'button';
      row.append(checkLabel, playNow);
      li.append(row);
      listEl.append(li);
    }
    if (!containers.length && !items.length) {
      listEl.append(element('li', tr('表示できるメディアがありません。', 'No media items found here.')));
    }
  };

  const loadFolder = async node => {
    if (!activeServer) return;
    info.textContent = tr('読み込み中…', 'Loading…');
    listEl.replaceChildren();
    addAllBtn.disabled = true;
    try {
      const data = await api.dlnaBrowse({ controlUrl: activeServer.controlUrl, objectId: node.id });
      renderFolder(data);
    } catch (error) {
      info.textContent = tr('読み込みエラー: ', 'Load error: ') + error.message;
    }
  };

  const scanServers = async () => {
    info.textContent = tr('LAN内のDLNA / UPnPサーバーを検索中…', 'Searching for DLNA / UPnP servers on LAN…');
    serverSelect.replaceChildren();
    listEl.replaceChildren();
    rescanBtn.disabled = true;
    try {
      servers = await api.dlnaDiscover();
      if (!servers.length) {
        info.textContent = tr('DLNA / UPnPサーバーが見つかりませんでした。NASやPCのメディアサーバーが有効か確認してください。', 'No DLNA / UPnP servers found on your LAN.');
        return;
      }
      for (const srv of servers) {
        const opt = document.createElement('option');
        opt.value = srv.id;
        opt.textContent = srv.manufacturer ? `${srv.name} (${srv.manufacturer})` : srv.name;
        serverSelect.append(opt);
      }
      activeServer = servers[0];
      stack = [{ id: '0', title: 'Root' }];
      await loadFolder(stack[0]);
    } catch (error) {
      info.textContent = error.message;
    } finally {
      rescanBtn.disabled = false;
    }
  };

  serverSelect.onchange = () => {
    activeServer = servers.find(s => s.id === serverSelect.value) || null;
    stack = [{ id: '0', title: 'Root' }];
    if (activeServer) loadFolder(stack[0]);
  };

  scanServers();
  if (!await modal(tr('DLNA / UPnP サーバーを開く', 'Open DLNA / UPnP server'), wrap)) return;
  const chosen = currentItems.filter(item => selectedUrls.has(item.url));
  if (!chosen.length) return;
  const added = await api.dlnaAdd({ items: chosen, serverName: activeServer?.name || 'DLNA' });
  if (added?.length) addFilesToLibrary(added);
}
async function openSmb() {
  const wrap = element('div', null, 'settings-pane');

  // Step 1: Connect form
  const connectPane = element('div', null, 'settings-pane');
  const targetInput = textInput('text');
  targetInput.placeholder = api.platform === 'win32' ? '\\\\192.168.1.10\\media / smb://nas/media' : 'smb://192.168.1.10/media';
  const userInput = textInput('text');
  userInput.placeholder = tr('ゲスト接続時は空欄', 'Leave blank for guest');
  const passInput = textInput('password');
  passInput.placeholder = tr('パスワード（任意）', 'Password (optional)');
  if (Array.isArray(state.smbHistory) && state.smbHistory[0]) {
    targetInput.value = state.smbHistory[0].target || '';
    userInput.value = state.smbHistory[0].username || '';
  }
  const connectMsg = element('p', '', 'hint');
  const connectBtn = button(tr('接続してブラウズ', 'Connect & Browse'), () => connectAndBrowse(), 'primary');
  connectBtn.type = 'button';

  const historyBox = element('div', null, 'settings-pane');
  const recordSmbHistory = ({ target, username, label }) => {
    const cleanTarget = String(target || '').trim();
    if (!cleanTarget) return;
    const cleanUser = String(username || '').trim();
    const cleanLabel = String(label || cleanTarget).trim();
    const list = Array.isArray(state.smbHistory) ? state.smbHistory : [];
    state.smbHistory = [
      { target: cleanTarget, username: cleanUser, label: cleanLabel, updatedAt: Date.now() },
      ...list.filter(item => !(item?.target === cleanTarget && (item?.username || '') === cleanUser))
    ].slice(0, 15);
    save();
    renderSmbHistory();
  };
  const renderSmbHistory = () => {
    historyBox.replaceChildren();
    const list = Array.isArray(state.smbHistory) ? state.smbHistory : [];
    if (!list.length) return;
    const head = element('div', null, 'row');
    head.style.justifyContent = 'space-between';
    head.append(element('p', tr('接続履歴:', 'Recent SMB shares:'), 'hint'));
    const clearAllBtn = button(tr('履歴をすべて削除', 'Clear history'), () => {
      state.smbHistory = [];
      save();
      renderSmbHistory();
    });
    clearAllBtn.type = 'button';
    head.append(clearAllBtn);
    historyBox.append(head);
    const listElHist = document.createElement('ul');
    listElHist.className = 'items';
    listElHist.style.maxHeight = '140px';
    listElHist.style.overflow = 'auto';
    list.forEach((entry, idx) => {
      const li = document.createElement('li');
      const row = element('div', null, 'row');
      row.style.width = '100%';
      row.style.justifyContent = 'space-between';
      const labelText = entry.username ? `${entry.target} (${entry.username})` : entry.target;
      const pickBtn = button(labelText, () => {
        targetInput.value = entry.target || '';
        userInput.value = entry.username || '';
        passInput.value = '';
        connectAndBrowse();
      });
      pickBtn.type = 'button';
      pickBtn.style.flex = '1';
      pickBtn.style.textAlign = 'left';
      const delBtn = button('×', () => {
        state.smbHistory.splice(idx, 1);
        save();
        renderSmbHistory();
      });
      delBtn.type = 'button';
      delBtn.setAttribute('aria-label', tr('この接続履歴を削除', 'Delete this SMB history entry'));
      delBtn.title = tr('削除', 'Delete');
      row.append(pickBtn, delBtn);
      li.append(row);
      listElHist.append(li);
    });
    historyBox.append(listElHist);
  };
  renderSmbHistory();

  const mountsBox = element('div', null, 'settings-pane');
  api.smbMounts?.().then(list => {
    if (!list?.length) return;
    mountsBox.append(element('p', tr('接続済みのSMB共有:', 'Mounted SMB shares:'), 'hint'));
    const row = element('div', null, 'row');
    for (const m of list) {
      const mb = button(`${m.host}/${m.share}`, () => {
        targetInput.value = `smb://${m.host}/${m.share}`;
        connectAndBrowse();
      });
      mb.type = 'button';
      row.append(mb);
    }
    mountsBox.append(row);
  }).catch(() => {});

  connectPane.append(
    labelled(tr('共有パスまたはURL (smb:// または \\\\host\\share)', 'Share URL or UNC path (smb:// or \\\\host\\share)'), targetInput),
    labelled(tr('ユーザー名（任意）', 'Username (optional)'), userInput),
    labelled(tr('パスワード（任意）', 'Password (optional)'), passInput),
    connectBtn,
    connectMsg,
    historyBox,
    mountsBox
  );

  // Step 2: Folder browser
  const browsePane = element('div', null, 'settings-pane');
  browsePane.hidden = true;
  const navRow = element('div', null, 'row');
  const backConnectBtn = button(tr('接続先を変更', 'Change share'), () => {
    browsePane.hidden = true;
    connectPane.hidden = false;
  });
  backConnectBtn.type = 'button';
  const upBtn = button(tr('上へ', 'Up'), () => {
    if (stack.length > 1) {
      stack.pop();
      loadSmbDir(stack[stack.length - 1].path);
    }
  });
  upBtn.type = 'button';
  navRow.append(backConnectBtn, upBtn);

  const crumbsEl = element('div', null, 'path-breadcrumbs');
  const listEl = document.createElement('ul');
  listEl.className = 'items';
  listEl.style.maxHeight = '280px';
  listEl.style.overflow = 'auto';

  const watchCb = document.createElement('input');
  watchCb.type = 'checkbox';
  watchCb.checked = false;
  const addAllBtn = button(tr('このフォルダをすべて追加', 'Add all in folder'), async () => {
    if (!currentDirPath) return;
    addAllBtn.disabled = true;
    try {
      const res = await api.smbAdd({ folderPath: currentDirPath, rootPath, watch: watchCb.checked });
      if (res?.files) await syncLibraryFiles(res.files);
      if (res?.added?.length) addFilesToLibrary(res.added);
      $('modal').close('cancel');
    } finally {
      addAllBtn.disabled = false;
    }
  });
  addAllBtn.type = 'button';
  const actionRow = element('div', null, 'row');
  actionRow.append(addAllBtn, labelled(tr('監視フォルダにも登録', 'Also watch folder'), watchCb));
  browsePane.append(navRow, crumbsEl, listEl, actionRow);
  wrap.append(connectPane, browsePane);

  let rootPath = '';
  let rootLabel = '';
  let currentDirPath = '';
  let currentFiles = [];
  let stack = [];
  const selectedPaths = new Set();

  const renderCrumbs = count => {
    crumbsEl.replaceChildren();
    stack.forEach((node, idx) => {
      if (idx > 0) crumbsEl.append(element('span', '/'));
      const isLast = idx === stack.length - 1;
      const crumb = button(node.title, () => {
        if (!isLast) {
          stack = stack.slice(0, idx + 1);
          loadSmbDir(stack[idx].path);
        }
      }, 'crumb-btn');
      crumb.type = 'button';
      if (isLast) crumb.setAttribute('aria-current', 'location');
      crumbsEl.append(crumb);
    });
    crumbsEl.append(element('span', ` (${count})`));
  };

  const loadSmbDir = async dirPath => {
    upBtn.disabled = stack.length <= 1;
    addAllBtn.disabled = true;
    listEl.replaceChildren(element('li', tr('読み込み中…', 'Loading…')));
    try {
      const data = await api.smbBrowse({ rootPath, dirPath });
      currentDirPath = data.path;
      currentFiles = data.files || [];
      addAllBtn.disabled = !currentFiles.length;
      renderCrumbs((data.folders?.length || 0) + currentFiles.length);
      listEl.replaceChildren();
      for (const f of data.folders || []) {
        const li = document.createElement('li');
        const btn = button(`📁 ${f.name}`, () => {
          stack.push({ path: f.path, title: f.name });
          loadSmbDir(f.path);
        });
        btn.type = 'button';
        btn.style.width = '100%';
        btn.style.textAlign = 'left';
        li.append(btn);
        listEl.append(li);
      }
      for (const file of currentFiles) {
        const li = document.createElement('li');
        const row = element('div', null, 'row');
        row.style.width = '100%';
        row.style.justifyContent = 'space-between';
        const checkLabel = element('label', null, 'row');
        checkLabel.style.flex = '1';
        checkLabel.style.minWidth = '0';
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = selectedPaths.has(file.path);
        cb.onchange = () => {
          if (cb.checked) selectedPaths.add(file.path);
          else selectedPaths.delete(file.path);
        };
        const nameSpan = element('span', `${file.mediaType === 'video' ? '🎬' : '🎵'} ${file.name}`);
        nameSpan.style.flex = '1';
        checkLabel.append(cb, nameSpan);
        const playNow = button(tr('再生', 'Play'), async e => {
          e.preventDefault();
          e.stopPropagation();
          playNow.disabled = true;
          try {
            const res = await api.smbAdd({ paths: [file.path], rootPath });
            if (res?.files) await syncLibraryFiles(res.files);
            $('modal').close('cancel');
            if (res?.added?.length) await enqueue(res.added, true);
          } finally {
            playNow.disabled = false;
          }
        });
        playNow.type = 'button';
        row.append(checkLabel, playNow);
        li.append(row);
        listEl.append(li);
      }
      if (!data.folders?.length && !currentFiles.length) {
        listEl.append(element('li', tr('表示できるフォルダやメディアがありません。', 'No folders or media files found here.')));
      }
    } catch (error) {
      listEl.replaceChildren(element('li', tr('読み込みエラー: ', 'Load error: ') + error.message));
    }
  };

  const connectAndBrowse = async () => {
    const target = targetInput.value.trim();
    if (!target) {
      connectMsg.textContent = tr('共有パスまたはURLを入力してください。', 'Enter an SMB URL or UNC path.');
      return false;
    }
    connectBtn.disabled = true;
    connectMsg.textContent = tr('SMB共有に接続中…', 'Connecting to SMB share…');
    try {
      const res = await api.smbConnect({
        target,
        username: userInput.value.trim(),
        password: passInput.value,
        browseOnly: true
      });
      rootPath = res.mountPath;
      rootLabel = res.label || `${res.host}/${res.share}`;
      recordSmbHistory({ target, username: userInput.value.trim(), label: rootLabel });
      stack = [{ path: rootPath, title: rootLabel }];
      connectMsg.textContent = '';
      connectPane.hidden = true;
      browsePane.hidden = false;
      await loadSmbDir(rootPath);
      return true;
    } catch (error) {
      connectMsg.textContent = tr('接続に失敗しました: ', 'Connection failed: ') + error.message;
      return false;
    } finally {
      connectBtn.disabled = false;
    }
  };

  if (!await modal(tr('SMB 共有フォルダを接続', 'Connect SMB share'), wrap)) return;
  if (browsePane.hidden) {
    if (!targetInput.value.trim()) return;
    status(tr('SMB共有に接続中…', 'Connecting to SMB share…'));
    try {
      const res = await api.smbConnect({
        target: targetInput.value.trim(),
        username: userInput.value.trim(),
        password: passInput.value,
        watch: watchCb.checked
      });
      recordSmbHistory({ target: targetInput.value.trim(), username: userInput.value.trim(), label: res?.label });
      if (res?.files) await syncLibraryFiles(res.files);
      if (res?.added?.length) {
        addFilesToLibrary(res.added);
        status(tr('{label} から {count} 件を追加しました。', 'Added {count} items from {label}.', { label: res.label, count: res.added.length }), 3500);
      }
    } catch (error) {
      status(tr('SMB接続に失敗しました: ', 'SMB connection failed: ') + error.message, 5000);
    }
    return;
  }
  const chosen = [...selectedPaths];
  if (!chosen.length) return;
  const res = await api.smbAdd({ paths: chosen, rootPath });
  if (res?.files) await syncLibraryFiles(res.files);
  if (res?.added?.length) addFilesToLibrary(res.added);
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
async function syncLibraryFiles(liveFiles) {
  const list = liveFiles || await api.files();
  const liveIds = new Set(list.map(item => item.id));
  const activeIds = new Set([...state.queue,...state.lists.flatMap(l => l.ids),...(current ? [current.id] : [])]);
  let libraryChanged = false;
  for (const item of list) items.set(item.id,item);
  for (const [id,item] of [...items]) {
    if (!item.youtube && !item.url && !liveIds.has(id)) {
      items.delete(id);
      state.queue = state.queue.filter(q => q !== id);
      state.history = state.history.filter(h => h !== id);
      state.favorites = (state.favorites || []).filter(f => f !== id);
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
  if (current && !items.has(current.id)) clearCurrent();
  else if (current) state.index = state.queue.indexOf(current.id);
  const nextShared = config.shared.filter(id => items.has(id));
  if (nextShared.length !== config.shared.length) {
    config.shared = nextShared;
    config.subtitleShares = config.subtitleShares.filter(id => nextShared.includes(id));
    await api.share(config.shared,config.subtitleShares);
  }
  if (libraryChanged) { renderLists(); await save(true); }
}
async function removeFromLibrary(id) {
  const containing = (state.lists || []).filter(list => Array.isArray(list.ids) && list.ids.includes(id));
  if (containing.length) {
    const ok = confirm(tr(
      '「{name}」は次のプレイリストに含まれています：\n{lists}\n\nライブラリから削除すると、プレイリストからも再生できなくなります。削除しますか？',
      '"{name}" is in the following playlists:\n{lists}\n\nRemoving it from the library will prevent it from playing in those playlists. Remove anyway?',
      {name:itemName(id),lists:containing.map(list => list.name).join(', ')}
    ));
    if (!ok) return;
  }
  items.delete(id);
  if (current?.id === id) clearCurrent();
  state.queue = state.queue.filter(q => q !== id);
  state.index = current ? state.queue.indexOf(current.id) : Math.min(state.index,state.queue.length-1);
  state.history = state.history.filter(h => h !== id);
  state.favorites = (state.favorites || []).filter(f => f !== id);
  await api.removeFile(id);
  gapless?.schedule();
  renderLists();
  await save(true);
}
async function sharing() {
  const [networks,liveFiles] = await Promise.all([api.interfaces(),api.files()]);
  await syncLibraryFiles(liveFiles);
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
  const shareRows = new Map(files.map(item => {
    const line = document.createElement('div');
    line.className = 'row';
    line.append(labelled(item.name,checks.get(item.id)));
    if (subtitleSets.get(item.id)?.length) {
      const check = textInput('checkbox');
      check.checked = config.subtitleShares.includes(item.id);
      subtitleChecks.set(item.id,check);
      line.append(labelled(tr('字幕も共有','Share subtitles'),check));
    }
    return [item.id,line];
  }));
  const picker = document.createElement('select');
  const folders = new Map(files.filter(item => item.folderId).map(item => [item.folderId,item.folder]));
  const folderOptions = element('optgroup');
  folderOptions.label = tr('フォルダ','Folders');
  for (const [id,name] of folders) folderOptions.append(option(name,'folder:'+id));
  const lists = element('optgroup');
  lists.label = tr('プレイリスト','Playlists');
  state.lists.forEach((list,index) => lists.append(option(list.name,String(index))));
  picker.replaceChildren(option(tr('現在の再生キュー','Current queue'),'queue'),
    option(tr('ライブラリ全体','Entire library'),'library'),folderOptions,lists);
  const selectionHint = element('p',null,'share-selection-hint');
  selectionHint.setAttribute('role','status');
  const shareList = element('div',null,'share-list');
  shareList.append(...shareRows.values());
  const visibleIds = () => {
    const choice = picker.value;
    return new Set(choice === 'queue' ? state.queue : choice === 'library' ? files.map(item => item.id) :
      choice.startsWith('folder:') ? files.filter(item => item.folderId === choice.slice(7)).map(item => item.id) : state.lists[Number(choice)]?.ids || []);
  };
  const updateShareView = () => {
    const ids = visibleIds();
    for (const [id,line] of shareRows) line.hidden = !ids.has(id);
    const outside = [...checks].filter(([id,check]) => check.checked && !ids.has(id)).length;
    const count = [...checks].filter(([,check]) => check.checked).length;
    selectionHint.textContent = outside ?
      tr('共有予定: {count}件。この一覧の外にも{outside}件が選択されています。「ライブラリ全体」で確認できます。','Selected for sharing: {count}. {outside} selected items are outside this view; select Entire library to review them.',{count,outside}) :
      tr('共有予定: {count}件。チェックした項目だけが共有されます。','Selected for sharing: {count}. Only checked items will be shared.',{count});
  };
  picker.onchange = updateShareView;
  for (const check of checks.values()) check.onchange = updateShareView;
  const selectShown = button(tr('表示中の項目だけを共有','Share only items shown'),() => {
    const ids = visibleIds();
    for (const [id,check] of checks) check.checked = ids.has(id);
    updateShareView();
  });
  const clearSelection = button(tr('選択をすべて解除','Clear all selections'),() => {
    for (const check of checks.values()) check.checked = false;
    updateShareView();
  });
  updateShareView();
  const connection = document.createElement('div');
  connection.className = 'lan-card';
  connection.hidden = !activeLan;
  const devices = document.createElement('div');
  devices.className = 'lan-devices';
  let deviceSnapshot = '';
  const updateDevices = async (force = false) => {
    const list = await api.devices();
    const snapshot = JSON.stringify(list);
    if (!force && snapshot === deviceSnapshot) return;
    deviceSnapshot = snapshot;
    devices.replaceChildren();
    if (!list.length) {
      devices.append(element('p',tr('接続中の端末はありません。接続後にここでホスト操作を許可できます。','No paired devices yet. After connecting, allow host control here.'),'lan-devices-empty'));
      return;
    }
    for (const device of list) {
      const line = element('section',null,'lan-device-card');
      const actions = element('div',null,'row');
      const check = textInput('checkbox');
      check.checked = device.control;
      check.onchange = async () => {
        await api.permission(device.id,check.checked);
        updateDevices(true);
      };
      const label = device.name ? `${device.name} (${device.id.slice(0,6)})` : device.id;
      actions.append(label,labelled(tr('ホスト操作','Host control'),check),button(tr('解除','Revoke'),async () => {
        await api.permission(device.id,null);
        updateDevices(true);
      }));
      const expiry = element('p',device.expiresAt ? tr('接続期限: {time}','Connection expires: {time}',{time:new Date(device.expiresAt).toLocaleString(state.language)}) : tr('接続期限なし','No connection expiry'));
      const lifetime = element('select');
      lifetime.replaceChildren(...[15,30,120,480,1440].map(minutes => option(tr('{minutes}分','{minutes} minutes',{minutes}),String(minutes))));
      lifetime.value = '120';
      const renew = button(tr('期限を再設定','Reset expiry'),async () => {
        try { await api.lanDevice(device.id,{minutes:Number(lifetime.value)}); await updateDevices(true); }
        catch (error) { expiry.textContent = error.message; }
      });
      const scope = element('select');
      scope.replaceChildren(option(tr('共有中のすべての項目','All globally shared items'),'all'),option(tr('この端末用に選択','Choose for this device'),'custom'));
      scope.value = device.sharedIds === null ? 'all' : 'custom';
      const scopeList = element('div',null,'lan-device-scope');
      const scopeChecks = new Map(files.filter(item => config.shared.includes(item.id)).map(item => {
        const input = textInput('checkbox');
        input.checked = device.sharedIds === null || device.sharedIds.includes(item.id);
        scopeList.append(labelled(item.name,input));
        return [item.id,input];
      }));
      scopeList.hidden = scope.value === 'all';
      scope.onchange = () => { scopeList.hidden = scope.value === 'all'; };
      const scopeResult = element('span');
      const saveScope = button(tr('共有範囲を適用','Apply share scope'),async () => {
        try {
          await api.lanDevice(device.id,{sharedIds:scope.value === 'all' ? null : [...scopeChecks].filter(([,input]) => input.checked).map(([id]) => id)});
          await updateDevices(true);
        } catch (error) { scopeResult.textContent = error.message; }
      });
      const scopeDetails = element('details');
      scopeDetails.append(element('summary',tr('この端末の共有範囲','This device’s share scope')),scope,scopeList,saveScope,scopeResult);
      line.append(actions,expiry,labelled(tr('今からの有効期間','Lifetime from now'),lifetime),renew,scopeDetails);
      devices.append(line);
    }
  };
  let urlCopyTimer;
  let pairingCode,codeExpiry;
  const updateConnectionInfo = async () => {
    if (!activeLan || !pairingCode) return;
    const info = await api.lanInfo();
    if (!info) return;
    Object.assign(activeLan,info);
    pairingCode.textContent = info.code;
    codeExpiry.textContent = info.codeExpiresAt <= Date.now() ? tr('コードの期限が切れました。再発行してください。','Code expired. Reissue it to pair a new device.') :
      tr('コードの期限: {time}','Code expires: {time}',{time:new Date(info.codeExpiresAt).toLocaleString(state.language)});
  };
  if (activeLan) {
    const body = element('div');
    const urlHint = element('span',tr('クリックでコピー','Click to copy'),'lan-url-hint');
    const urlButton = button('',async () => {
      await api.copyNotes(activeLan.url);
      urlHint.textContent = tr('コピーしました','Copied');
      clearTimeout(urlCopyTimer);
      urlCopyTimer = setTimeout(() => { urlHint.textContent = tr('クリックでコピー','Click to copy'); },1800);
    },'lan-url');
    urlButton.append(element('code',activeLan.url),urlHint);
    controlHint(urlButton,'URLをコピー','Copy URL');
    pairingCode = element('strong',activeLan.code,'lan-code');
    codeExpiry = element('p');
    body.append(element('div',tr('ペアリングコード','Pairing code')),pairingCode,codeExpiry,
      button(tr('コードを再発行','Reissue code'),async () => {
        try { await api.lanRotateCode(); await updateConnectionInfo(); }
        catch (error) { codeExpiry.textContent = error.message; }
      }),
      urlButton,element('br'));
    if (activeLan.protocol === 'https') body.append(
      element('p',tr('初回接続では証明書のSHA-256指紋を下の値と照合してから信頼してください。証明書を保存して端末に転送・インストールすることもできます。','Before trusting the certificate on first connection, compare its SHA-256 fingerprint with the value below. You can also save and transfer the certificate to your device.')),
      element('code',activeLan.fingerprint || '','lan-fingerprint'),
      element('p',tr('インストール用証明書のSHA-256指紋','SHA-256 fingerprint of the certificate to install')),
      element('code',activeLan.trustFingerprint || '','lan-fingerprint'),
      button(tr('証明書を保存','Save certificate'),async () => {
        try { await api.lanCertificateSave(); } catch (error) { status(error.message); }
      }));
    body.append(button(tr('接続端末を更新','Refresh paired devices'),() => updateDevices(true)));
    connection.append(qrImage(activeLan.url),body);
    updateDevices(true);
    updateConnectionInfo();
  }
  const deviceTimer = activeLan ? setInterval(() => {
    updateDevices().catch(error => status(error.message));
    updateConnectionInfo().catch(error => status(error.message));
  },1000) : null;
  const lanSettingsBtn = button(tr('⚙ LAN設定を開く','⚙ LAN settings'),() => {
    $('modal').close('cancel');
    openSettings('lan');
  });
  lanSettingsBtn.type = 'button';
  const secureLan = (activeLan?.protocol || state.lanProtocol) === 'https';
  const accepted = await modal(tr('ブラウザ・LAN共有','Browser and LAN sharing'),labelled(tr('ネットワーク','Network'),network),lanSettingsBtn,
      element('p',secureLan ? tr('LAN共有はHTTPSで暗号化されます。初回はホストの証明書を確認してください。証明書が一致しない場合は接続しないでください。','LAN sharing is encrypted with HTTPS. Verify the host certificate on first connection. Do not connect if the certificate does not match.') :
        tr('LAN共有はHTTP通信です。証明書なしで接続できますが、通信は暗号化されません。設定の「LAN共有」でHTTPSに変更できます。','LAN sharing uses HTTP. No certificate is needed, but traffic is not encrypted. Select HTTPS in Settings → LAN sharing to encrypt traffic.'),'lan-security-warning'),
      connection,devices,labelled(tr('表示する項目','Show items'),picker),selectionHint,selectShown,clearSelection,shareList);
  if (deviceTimer) clearInterval(deviceTimer);
  clearTimeout(urlCopyTimer);
  if (!accepted) return;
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
async function exportM3u(list) {
  let text;
  try { await save(true); text = await api.playlistExport(list.ids); }
  catch (error) { status(error.message); return; }
  const url = URL.createObjectURL(new Blob([text],{type:'application/vnd.apple.mpegurl;charset=utf-8'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = (list.name || 'playlist').replace(/[\\/:*?"<>|]/g,'_') + '.m3u8';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url),2000);
}
async function importM3u(file) {
  if (!file || file.size > 2*1024*1024) return;
  const text = await file.text();
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(line => line && !line.startsWith('#'));
  let result;
  try { await save(true); result = await api.playlistMatch(lines); }
  catch (error) { status(error.message); return; }
  const {ids,ambiguous,missing} = result;
  if (!ids.length) {
    status(ambiguous ? tr('同名のファイルが複数あるため特定できません。フルパス付きのプレイリストを使用してください。','Multiple files have the same name. Use a playlist with full paths.') : tr('一致する曲がライブラリに見つかりませんでした。','No matching tracks found in library.'));
    return;
  }
  state.lists.push({name:file.name.replace(/\.m3u8?$/i,'') || tr('インポート','Imported'),ids});
  renderLists(); save();
  status(tr('{count}曲のプレイリストを読み込みました。','Imported {count} tracks.',{count:ids.length})+
    (ambiguous || missing ? tr(' 特定できない項目を{count}件スキップしました。',' Skipped {count} unresolved entries.',{count:ambiguous+missing}) : ''));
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
function syncMiniControls() {
  const onTop = state?.miniAlwaysOnTop !== false;
  const opacity = limit(Number(state?.miniOpacity ?? 1) || 1,.4,1);
  if ($('miniPin')) $('miniPin').setAttribute('aria-pressed',String(onTop));
  if ($('miniOpacity')) $('miniOpacity').value = String(opacity);
}
function openCommandPalette() {
  const dlg = $('commandPalette');
  const input = $('commandPaletteInput');
  const listEl = $('commandPaletteList');
  if (!dlg || !input || !listEl) return;
  if (dlg.open) { dlg.close(); return; }
  const buildCommands = () => {
    const cmds = [
      {group:tr('モード','Modes'),icon:'▣',title:tr('動画モード','Video mode'),run:() => { state.purpose = 'video'; renderMode(); save(); }},
      {group:tr('モード','Modes'),icon:'♫',title:tr('音楽モード','Music mode'),run:() => { state.purpose = 'music'; renderMode(); save(); }},
      {group:tr('モード','Modes'),icon:'☾',title:tr('リラクゼーションモード','Relaxation mode'),run:() => { state.purpose = 'relax'; renderMode(); save(); }},
      {group:tr('モード','Modes'),icon:'◎',title:tr('瞑想モード','Meditation mode'),run:() => { state.purpose = 'meditation'; renderMode(); save(); }},
      {group:tr('モード','Modes'),icon:'⚡',title:tr('筋トレモード','Workout mode'),run:() => { state.purpose = 'workout'; renderMode(); save(); }},
      {group:tr('調律・音響','Sound & tuning'),icon:'♪',title:tr('調律: オリジナル (440 Hz)','Tuning: Original (440 Hz)'),run:async () => { write('tuning','0'); if (await awakeAudio()) updateAudio(); save(); }},
      {group:tr('調律・音響','Sound & tuning'),icon:'♪',title:'A4 = 432 Hz',run:async () => { write('tuning','-31.77'); if (await awakeAudio()) updateAudio(); save(); }},
      {group:tr('調律・音響','Sound & tuning'),icon:'♪',title:'C5 = 528 Hz',run:async () => { write('tuning','15.641287'); if (await awakeAudio()) updateAudio(); save(); }},
      {group:tr('調律・音響','Sound & tuning'),icon:'🔊',title:tr('出力プロファイル: スピーカー','Output profile: Speaker'),run:() => applyOutputProfile('speaker')},
      {group:tr('調律・音響','Sound & tuning'),icon:'🎧',title:tr('出力プロファイル: ヘッドホン','Output profile: Headphones'),run:() => applyOutputProfile('headphones')},
      {group:tr('調律・音響','Sound & tuning'),icon:'🌙',title:tr('出力プロファイル: 夜間・小音量','Output profile: Night'),run:() => applyOutputProfile('night')},
      {group:tr('操作','Actions'),icon:'＋',title:tr('ファイルを開く','Open files'),run:() => open()},
      {group:tr('操作','Actions'),icon:'📁',title:tr('フォルダを開く','Open folder'),run:() => $('openFolder').click()},
      {group:tr('操作','Actions'),icon:'📡',title:tr('DLNA / UPnP サーバーを開く','Open DLNA / UPnP server'),run:() => openDlna()},
      {group:tr('操作','Actions'),icon:'🖧',title:tr('SMB 共有フォルダを接続','Connect SMB share'),run:() => openSmb()},
      {group:tr('操作','Actions'),icon:'🔗',title:tr('URLを開く','Open URL'),run:() => openUrl()},
      {group:tr('操作','Actions'),icon:'▣',title:tr('ミニプレイヤーを切り替え','Toggle mini player'),run:() => $('mini').click()},
      {group:tr('操作','Actions'),icon:'✨',title:tr('ビジュアライザーを全画面表示','Fullscreen visualizer'),run:() => toggleVisualizerFullscreen(true)},
      {group:tr('操作','Actions'),icon:'🗣',title:tr('シャドーイングモードを切り替え','Toggle shadowing mode'),run:() => { state.shadowingMode = !state.shadowingMode; if ($('shadowingMode')) $('shadowingMode').checked = state.shadowingMode; save(); status(state.shadowingMode ? tr('シャドーイングを有効にしました。','Shadowing enabled.') : tr('シャドーイングを無効にしました。','Shadowing disabled.'),2200); }},
      {group:tr('操作','Actions'),icon:'◷',title:tr('スリープタイマー: 30分','Sleep timer: 30 min'),run:() => { write('sleepMinutes','30'); $('sleepStart').click(); }},
      {group:tr('操作','Actions'),icon:'⚙',title:tr('設定を開く','Open settings'),run:() => openSettings()},
      {group:tr('操作','Actions'),icon:'↑',title:tr('アップデートを確認','Check for updates'),run:() => checkUpdates()}
    ];
    for (const [id,scene] of Object.entries(builtInRelaxScenes)) {
      cmds.push({group:tr('シーン','Scenes'),icon:'☾',title:scene.name,run:() => { state.purpose = 'relax'; renderMode(); applyRelaxScene(id); }});
    }
    for (const scene of state.relaxScenes || []) {
      cmds.push({group:tr('シーン','Scenes'),icon:'☾',title:scene.name,run:() => { state.purpose = 'relax'; renderMode(); applyRelaxScene(scene.id); }});
    }
    for (const list of state.lists || []) {
      cmds.push({group:tr('プレイリスト','Playlists'),icon:'☰',title:list.name,sub:tr('{count}曲','{count} tracks',{count:list.ids.length}),run:() => loadList(list.ids)});
    }
    for (const item of items.values()) {
      if (item.youtube || item.missing) continue;
      const meta = state.metadata[item.id] || {};
      const sub = [meta.artist,meta.album].filter(Boolean).join(' · ');
      cmds.push({group:tr('ライブラリ','Library'),icon:isVideoItem(item) ? '▣' : '♫',title:itemName(item.id),sub,search:(itemName(item.id)+' '+sub).toLowerCase(),run:() => enqueue([item],true)});
    }
    return cmds;
  };
  const allCmds = buildCommands();
  let filtered = allCmds.slice(0,40), activeIdx = 0;
  const render = () => {
    const q = input.value.trim().toLowerCase();
    const terms = q ? q.split(/\s+/).filter(Boolean) : [];
    filtered = (terms.length
      ? allCmds.filter(c => {
          const hay = (c.search || (c.title + ' ' + (c.sub || '') + ' ' + c.group)).toLowerCase();
          return terms.every(term => hay.includes(term));
        })
      : allCmds).slice(0,40);
    activeIdx = Math.max(0,Math.min(activeIdx,Math.max(0,filtered.length - 1)));
    listEl.replaceChildren();
    if (!filtered.length) {
      listEl.append(element('li',tr('一致する項目がありません。','No matching commands or tracks.'),'command-palette-empty'));
      return;
    }
    filtered.forEach((cmd,idx) => {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'command-palette-item';
      btn.setAttribute('role','option');
      btn.setAttribute('aria-selected',String(idx === activeIdx));
      const main = element('span',null,'command-palette-item-main');
      main.append(element('span',cmd.icon),element('span',cmd.title,'command-palette-item-title'));
      btn.append(main,element('span',cmd.sub || cmd.group,'command-palette-item-sub'));
      btn.onclick = () => { dlg.close(); cmd.run(); };
      li.append(btn);
      listEl.append(li);
    });
    listEl.querySelector('[aria-selected="true"]')?.scrollIntoView({block:'nearest'});
  };
  input.value = '';
  input.oninput = () => { activeIdx = 0; render(); };
  input.onkeydown = event => {
    if (event.key === 'ArrowDown') { event.preventDefault(); activeIdx = (activeIdx + 1) % Math.max(1,filtered.length); render(); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); activeIdx = (activeIdx - 1 + Math.max(1,filtered.length)) % Math.max(1,filtered.length); render(); }
    else if (event.key === 'Enter' && filtered[activeIdx]) { event.preventDefault(); const chosen = filtered[activeIdx]; dlg.close(); chosen.run(); }
  };
  dlg.onclick = event => { if (event.target === dlg) dlg.close(); };
  render();
  dlg.showModal();
  input.focus();
}
function wire() {
  trackAnchor = $('cc');
  const popovers = [[$('lanPopover'),$('lanButton'),'end'],[$('displayPopover'),$('displayMenu'),'end'],[$('trackTools'),$('cc'),'end'],[$('sleepPopover'),$('sleepButton'),'end'],[$('videoTools'),$('stageVideo'),'end']];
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
    const menu = $('contextMenu');
    if (menu?.matches(':popover-open') && !menu.contains(event.target) && event.button !== 2 && !(event.button === 0 && event.ctrlKey)) {
      menu.hidePopover();
    }
  },true);
  document.addEventListener('contextmenu',event => {
    const menu = $('contextMenu');
    if (menu?.matches(':popover-open') && !event.defaultPrevented && !menu.contains(event.target)) {
      menu.hidePopover();
    }
  });
  window.addEventListener('blur',() => {
    const menu = $('contextMenu');
    if (menu?.matches(':popover-open')) menu.hidePopover();
  });
  document.addEventListener('keydown',event => {
    const menu = $('contextMenu');
    if (menu?.matches(':popover-open')) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        const anchor = contextAnchor;
        menu.hidePopover();
        anchor?.focus();
        return;
      }
      const menuItems = Array.from(menu.querySelectorAll('[role=menuitem]:not(:disabled)'));
      const index = menuItems.indexOf(document.activeElement);
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? menuItems.length-1 :
        event.key === 'ArrowDown' ? (index+1)%menuItems.length : event.key === 'ArrowUp' ? (index-1+menuItems.length)%menuItems.length : -1;
      if (next >= 0 && menuItems.length) { event.preventDefault(); menuItems[next]?.focus(); }
      return;
    }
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
  actions = {
    open,stageOpen:open,
    openFiles:async () => {
      $('fileMenu').open = false;
      const entries = await api.open();
      if (!entries.length) return;
      addFilesToLibrary(entries);
    },
    openFolder:async () => {
      $('fileMenu').open = false;
      const entries = await api.openFolder({
        includeSubfolders:Boolean(state.folderIncludeSubfolders),
        maxFiles:Number.isFinite(Number(state.folderMaxFiles)) ? Number(state.folderMaxFiles) : 2000
      });
      if (!entries.length) return;
      addFilesToLibrary(entries);
    },openDlna:() => { $('fileMenu').open = false; return openDlna(); },openSmb:() => { $('fileMenu').open = false; return openSmb(); },url:openUrl,stageUrl:openUrl,playClipboard:() => { $('fileMenu').open = false; playClipboardUrl(); },play:toggle,stop,clearCurrent,previous:() => jump(-1),next:() => jump(1),seekBack10:() => { if (current && !current.youtube) seek(playbackTime() - 10); },seekForward10:() => { if (current && !current.youtube) seek(playbackTime() + 10); },retry:() => select(state.index,{manual:false}),
    convertDesktop:() => select(state.index,{converted:true,position:playbackTime()}),
    external:() => api.youtube(current.youtube),browser:() => { $('lanPopover').hidePopover(); return api.browser(); },sharing,
    fullscreen,stageFullscreen:fullscreen,theaterExit:fullscreen,
    drawerToggle:() => {
      if (isAutoMediaMode()) {
        state.drawerOpen = true;
        state.drawerFull = !state.drawerFull;
      } else {
        if (!state.drawerOpen) { state.drawerOpen = true; state.drawerFull = false; }
        else if (!state.drawerFull) { state.drawerFull = true; }
        else { state.drawerOpen = false; state.drawerFull = false; }
      }
      renderMode(); save();
    },
    autoMediaTab:() => {
      if (state.tab !== 'queue') {
        state.tab = 'queue';
      } else if (current) {
        state.drawerFull = !state.drawerFull;
      }
      state.drawerOpen = true;
      renderMode(); save();
    },
    autoAiTab:() => {
      state.tab = 'ai';
      state.drawerOpen = true;
      renderMode(); save();
    },
    autoAudioTab:() => {
      state.tab = 'audio';
      state.drawerOpen = true;
      renderMode(); save();
    },
    exitSimple:() => { chooseLevel('standard'); $('complexity').querySelector('[data-mode=standard]').focus(); },
    expandSimple:() => { chooseLevel('advanced'); $('complexity').querySelector('[data-mode=advanced]').focus(); },
    details:() => {
      if (mini) { mini = false; api.mini(false); renderMode(); }
      else if (state.drawerOpen && state.tab === 'audio') { state.drawerOpen = false; renderMode(); save(); }
      else showAudio();
    },
    musicEffects:() => { if (state.complexity === 'simple') chooseLevel('standard'); showAudio(); },
    mini:() => {
      mini = !mini;
      api.mini(mini,{alwaysOnTop:state.miniAlwaysOnTop !== false,opacity:state.miniOpacity ?? 1});
      syncMiniControls();
      renderMode();
    },
    darken:() => { $('dimOverlay').hidden = false; $('dimOverlay').focus(); },
    dimOverlay:() => { $('dimOverlay').hidden = true; },
    clearQueue:() => { state.queue = []; state.shuffle = false; preShuffleQueue = null; clearCurrent(); },
    clearHistory:() => { state.history = []; state.positions = {}; renderLists(); save(); },
    shuffleQueue,
    pointA:() => { if (current && !current.youtube) { segment = [playbackTime()]; status('A · '+clock(segment[0])); } },
    pointB:() => { if (segment.length && playbackTime() > segment[0]) { segment[1] = playbackTime(); gapless?.schedule(); rememberTrackSettings(); save(); status('A–B · '+clock(segment[0])+' / '+clock(segment[1])); } },
    clearAB:() => { segment = []; gapless?.schedule(); rememberTrackSettings(); save(); status(''); },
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
    resetAudioPlayback,
    presetSave:async () => {
      const keys = Object.keys(state.presets || {});
      const currentKey = value('presets');
      const initialKey = currentKey && Object.hasOwn(state.presets, currentKey) ? currentKey : '';
      const nameInput = textInput('text', initialKey);
      const nodes = [];
      let targetSelect = null;
      if (keys.length) {
        targetSelect = document.createElement('select');
        targetSelect.append(option(tr('新規プリセットとして保存','Save as new preset'), ''));
        for (const k of keys) targetSelect.append(option(tr('上書き: {name}','Overwrite: {name}',{name:k}), k));
        targetSelect.value = initialKey;
        targetSelect.onchange = () => { if (targetSelect.value) nameInput.value = targetSelect.value; };
        nodes.push(labelled(tr('保存先','Target'), targetSelect));
      }
      nodes.push(labelled(tr('名前','Name'), nameInput));
      if (!await modal(tr('再生設定プリセット','Playback preset'), ...nodes)) return;
      const name = (nameInput.value || '').trim().slice(0,60);
      if (name && !['__proto__','constructor','prototype'].includes(name)) {
        const replaceFrom = targetSelect?.value;
        if (replaceFrom && replaceFrom !== name && Object.hasOwn(state.presets, replaceFrom)) {
          delete state.presets[replaceFrom];
        }
        state.presets[name] = {...Object.fromEntries(fields.map(id => [id,value(id)])),sound:state.sound};
        state.activePreset = name;
        renderLists();
        $('presets').value = name;
        save();
        status(tr('プリセットを保存しました: ','Saved preset: ') + name, 2200);
      }
    },
    presetOverwrite:async () => {
      const keys = Object.keys(state.presets || {});
      if (!keys.length) return;
      let target = value('presets');
      if (!target || !Object.hasOwn(state.presets, target)) {
        const sel = document.createElement('select');
        for (const k of keys) sel.append(option(k, k));
        if (!await modal(tr('プリセットを上書き','Overwrite preset'), labelled(tr('上書きするプリセット','Preset to overwrite'), sel))) return;
        target = sel.value;
      }
      if (target && Object.hasOwn(state.presets, target)) {
        state.presets[target] = {...Object.fromEntries(fields.map(id => [id,value(id)])),sound:state.sound};
        state.activePreset = target;
        renderLists();
        $('presets').value = target;
        save();
        status(tr('プリセットを上書きしました: ','Overwrote preset: ') + target, 2200);
      }
    },
    presetDelete:async () => {
      const keys = Object.keys(state.presets || {});
      if (!keys.length) return;
      let target = value('presets');
      if (!target || !Object.hasOwn(state.presets, target)) {
        const sel = document.createElement('select');
        for (const k of keys) sel.append(option(k, k));
        if (!await modal(tr('プリセットを削除','Delete preset'), labelled(tr('削除するプリセット','Preset to delete'), sel))) return;
        target = sel.value;
      } else {
        if (!await modal(tr('プリセットを削除','Delete preset'), element('p', tr('「{name}」を削除しますか？','Delete "{name}"?',{name:target})))) return;
      }
      if (target && Object.hasOwn(state.presets, target)) {
        delete state.presets[target];
        if (state.activePreset === target) state.activePreset = '';
        $('presets').value = '';
        renderLists(); save();
        status(tr('プリセットを削除しました: ','Deleted preset: ') + target, 2200);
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
      if (sessionStarting) return;
      sessionStarting = true;
      try { if (!await awakeAudio()) return; }
      finally { sessionStarting = false; }
      if (session) return;
      const start = Date.now(), interval = limit(value('bellMinutes'),0,720)*60000;
      const soundscape = value('sessionSound');
      const duration = limit(value('meditationMinutes'),.1,720)*60000;
      const guide = limit(value('meditationGuideMinutes'),0,720)*60000;
      const closing = limit(value('meditationClosingMinutes'),0,720)*60000;
      const settings = meditationSettings();
      const scene = builtInRelaxScenes[value('meditationScene')] || state.relaxScenes.find(item => item.id === value('meditationScene'));
      const levels = scene?.levels || null;
      const ringStart = Boolean(value('bell'));
      session = {start,interval,next:interval > 0 ? start+interval : Infinity,end:start+duration,duration,sound:soundscape,
        levels,guide,closing,fullGuide:guide >= duration - 500 && closing === 0,
        endBell:Boolean(value('meditationEndBell')),fade:limit(value('meditationFade'),0,120),
        justRangStartBell:ringStart,phase:'',lastRemainSec:0,
        rampingSynced:Boolean(value('meditationRampingSync') && rampingScheduler),
        name:$('meditationPreset').selectedOptions[0]?.textContent || tr('カスタム設定','Custom settings'),settings};
      if (soundscape === 'music') play(); else pausePlayback();
      updateAmbience();
      if (session.rampingSynced && rampingScheduler.status === 'idle') {
        rampingScheduler.engine = audio.brainwave;
        const gainLevel = Math.min(OnigiriBrainwave.MAX_SAFE_GAIN, Math.max(.08, Number(value('toneVolume')) * Number(value('mixerMaster')) * .5));
        rampingScheduler.start(gainLevel);
      }
      updateTone();
      if (ringStart) sound(value('bellTone') ? Number(value('toneFrequency')) : 660,1.4);
      renderMeditationSession();
      api.awake(true); pollTimers(); publishHostState(true);
    },
    sessionPause:() => {
      if (!session) return;
      if (session.pausedAt) {
        const pause = Date.now()-session.pausedAt;
        session.start += pause;
        session.end += pause;
        if (Number.isFinite(session.next)) session.next += pause;
        session.pausedAt = 0;
        if (session.musicWasPlaying) play();
        if (session.rampingSynced && rampingScheduler?.status === 'paused') {
          const gainLevel = Math.min(OnigiriBrainwave.MAX_SAFE_GAIN, Math.max(.08, Number(value('toneVolume')) * Number(value('mixerMaster')) * .5));
          rampingScheduler.resume(gainLevel);
        }
      } else {
        session.pausedAt = Date.now();
        cancelGuideAudio();
        if ('speechSynthesis' in window) speechSynthesis.cancel();
      }
      if (session.pausedAt) {
        session.musicWasPlaying = session.sound === 'music' && !playbackPaused();
        if (session.musicWasPlaying) pausePlayback();
        if (session.rampingSynced && rampingScheduler?.status === 'running') rampingScheduler.pause();
      }
      updateAmbience();
      updateTone();
      renderMeditationSession();
      pollTimers();
      publishHostState(true);
    },
    sessionExtend:() => {
      if (!session) {
        const nextTotal = limit((Number(value('meditationMinutes')) || 1) + 1, .1, 720);
        write('meditationMinutes', nextTotal);
        $('meditationMinutes').dispatchEvent(new Event('input', {bubbles:true}));
        status(tr('1分延長しました。','Added one minute.'),1200);
        return;
      }
      session.end += 60000;
      session.duration += 60000;
      if (session.fullGuide) session.guide += 60000;
      status(tr('1分延長しました。','Added one minute.'),1200);
      pollTimers();
      publishHostState(true);
    },
    applyMeditationPhases:() => {
      const guide = limit(value('meditationGuideMinutesAdvanced'),0,720);
      const still = limit(value('meditationStillMinutes'),0,720);
      const closing = limit(value('meditationClosingMinutesAdvanced'),0,720);
      write('meditationGuideMinutes',guide);
      write('meditationClosingMinutes',closing);
      write('meditationMinutes',Math.max(.1,Math.round((guide+still+closing)*10)/10));
      syncMeditationPhaseInputs();
      syncMeditationPresetSelect();
      syncLiveMeditationSession('meditationGuideMinutes');
      save();
      pollTimers();
    },
    sessionEnd:() => endSession(),
    workoutStart:() => startWorkout(),
    workoutPause:() => pauseWorkout(),
    workoutSkip:() => skipWorkout(),
    workoutEnd:() => endWorkout(false)
  };
  for (const [id,action] of Object.entries(actions)) $(id).onclick = async () => {
    try { await action(); }
    catch (error) { status(error.message); }
  };
  $('meditationPreset').onchange = () => {
    const preset = meditationDefaults[value('meditationPreset')];
    if (preset) applyMeditationSettings({...preset,meditationScene:''});
  };
  $('savedMeditationPresets').onchange = () => {
    const preset = state.meditationPresets.find(item => item.id === value('savedMeditationPresets'));
    if (preset) {
      $('meditationPreset').value = 'custom';
      applyMeditationSettings(preset.settings);
    }
  };
  $('saveMeditationPreset').onclick = async () => {
    const name = await named(tr('マイセッションを保存','Save my session'),tr('名前','Name'));
    if (!name) return;
    state.meditationPresets.push({id:crypto.randomUUID(),name,settings:meditationSettings()});
    renderMeditationChoices();
    save();
  };
  $('replayMeditation').onclick = () => {
    const recent = state.meditationHistory?.[0];
    if (!recent) return;
    $('meditationPreset').value = 'custom';
    applyMeditationSettings(recent.settings);
    $('sessionStart').click();
  };
  $('meditationMinutes').oninput = () => {
    const prevTotal = Number(value('sessionMinutes')) || 0;
    const prevGuide = Number(value('meditationGuideMinutes')) || 0;
    const prevClosing = Number(value('meditationClosingMinutes')) || 0;
    const nextTotal = limit(value('meditationMinutes'), .1, 720);
    if (prevClosing === 0 && (prevGuide >= prevTotal - 0.01 || (prevGuide === 0 && state?.complexity !== 'advanced'))) {
      write('meditationGuideMinutes', nextTotal);
    }
    syncMeditationPhaseInputs();
    syncMeditationPresetSelect();
    save();
    pollTimers();
  };
  $('meditationGuideMinutes').oninput = () => {
    syncMeditationPhaseInputs();
    syncMeditationPresetSelect();
    syncLiveMeditationSession('meditationGuideMinutes');
    save();
    pollTimers();
  };
  $('meditationClosingMinutes').oninput = () => {
    syncMeditationPhaseInputs();
    syncMeditationPresetSelect();
    syncLiveMeditationSession('meditationClosingMinutes');
    save();
    pollTimers();
  };
  $('meditationGuideMinutesAdvanced').oninput = () => {
    write('meditationGuideMinutes', value('meditationGuideMinutesAdvanced'));
    syncMeditationPhaseInputs();
    syncMeditationPresetSelect();
    syncLiveMeditationSession('meditationGuideMinutes');
  };
  $('meditationClosingMinutesAdvanced').oninput = () => {
    write('meditationClosingMinutes', value('meditationClosingMinutesAdvanced'));
    syncMeditationPhaseInputs();
    syncMeditationPresetSelect();
    syncLiveMeditationSession('meditationClosingMinutes');
  };
  $('meditationStillMinutes').oninput = () => {};
  $('workoutPreset').onchange = () => { if (!workoutSession) renderWorkout(); save(); };
  $('workoutVoiceLevel').onchange = () => { prepareWorkoutCache(workoutSession?.plan || currentWorkoutPlan()); save(); };
  $('workoutVoiceEnabled').onchange = () => {
    if (!value('workoutVoiceEnabled')) {
      cancelGuideAudio();
      if ('speechSynthesis' in window) speechSynthesis.cancel();
    }
    prepareWorkoutCache(workoutSession?.plan || currentWorkoutPlan());
    save();
  };
  document.addEventListener('keydown',event => {
    if ($('modal').open || !$('dimOverlay').hidden || event.target.matches('input,select,textarea,button')) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (session && state?.purpose === 'meditation') {
      if (event.code === 'Space') { event.preventDefault(); $('sessionPause').click(); }
      else if (event.key === 'Escape') { event.preventDefault(); $('sessionEnd').click(); }
      else if (event.key === '+' || event.key === '=') { event.preventDefault(); $('sessionExtend').click(); }
    } else if (workoutSession && state?.purpose === 'workout') {
      if (event.code === 'Space') { event.preventDefault(); $('workoutPause').click(); }
      else if (event.code === 'ArrowRight') { event.preventDefault(); $('workoutSkip').click(); }
      else if (event.key === 'Escape') { event.preventDefault(); $('workoutEnd').click(); }
    }
  });
  const submitStageUrl = async () => {
    const input = $('stageUrlInput'), error = $('stageUrlError');
    const raw = input.value;
    const normalized = normalizeInputUrl(raw);
    let parsed;
    try { parsed = normalized ? unwrapRedirectorUrl(new URL(normalized)) : null; } catch {}
    const isYt = parsed && youtubeHosts.has(parsed.hostname.toLowerCase());
    const shortener = isShortenerUrl(raw);
    if (!parsed || (!isYt && !shortener && parsed.protocol !== 'https:')) {
      error.textContent = tr('入力したURLを確認してください。HTTPSの動画・音声URLまたはYouTubeの動画URLを利用できます。','Check the URL. Use an HTTPS video or audio URL, or a YouTube video URL.');
      input.focus();
      return;
    }
    if (isYt && parseYouTubeId(parsed) && playUrl(parsed.href)) { input.value = ''; error.textContent = ''; return; }
    if (await playUrlSmart(raw)) { input.value = ''; error.textContent = ''; status(); }
    else { error.textContent = tr('URLを展開・再生できませんでした。HTTPSの動画・音声URLまたはYouTubeのURLを確認してください。','Could not resolve or play URL. Check the HTTPS media or YouTube URL.'); input.focus(); }
  };
  $('stageUrlPlay').onclick = submitStageUrl;
  if ($('stageClipboardPlay')) $('stageClipboardPlay').onclick = () => playClipboardUrl();
  $('stageUrlInput').addEventListener('input',() => { $('stageUrlError').textContent = ''; });
  $('stageUrlInput').addEventListener('keydown',event => { if (event.key === 'Enter') { event.preventDefault(); submitStageUrl(); } });
  api.onMenu(id => {
    if (id === 'manual') { api.openManual().catch(error => status(error.message)); return; }
    if ($('modal').open) return;
    if (id === 'shortcuts') showShortcuts();
    else if (id === 'updates') openUpdates();
    else if (Object.hasOwn(actions,id)) $(id).click();
  });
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
    if (tab && (!isAutoMediaMode() || tab === 'queue')) { state.tab = tab; renderMode(); save(); }
  };
  $('queueView').onchange = () => { state.queueView = value('queueView'); renderMode(); save(); };
  for (const control of document.querySelectorAll('[data-media-view]')) {
    control.onclick = () => {
      state.queueView = control.dataset.mediaView; renderMode(); save();
    };
    control.oncontextmenu = event => {
      event.preventDefault();
      openContextMenu(mediaViewMenuItems(control.dataset.mediaView),event,control);
    };
  }
  $('browseLibrary').onclick = () => { state.tab = 'queue'; state.queueView = 'library'; state.drawerOpen = true; renderMode(); save(); };
  if ($('musicBrowseTabs')) {
    $('musicBrowseTabs').onclick = event => {
      const tab = event.target.closest('[data-music-tab]')?.dataset.musicTab;
      if (!tab) return;
      state.musicBrowseTab = tab;
      renderMusicBrowser();
      save();
    };
  }
  if ($('drawerResizer')) {
    const resizer = $('drawerResizer');
    const applyWidth = width => {
      const clamped = Math.round(Math.max(260,Math.min(640,width)));
      state.drawerWidth = clamped;
      document.body.style.setProperty('--drawer-width',clamped+'px');
    };
    resizer.addEventListener('pointerdown',event => {
      if (event.button !== 0) return;
      event.preventDefault();
      resizer.classList.add('is-dragging');
      resizer.setPointerCapture(event.pointerId);
      const onMove = moveEvent => applyWidth(window.innerWidth - moveEvent.clientX);
      const onUp = () => {
        resizer.classList.remove('is-dragging');
        resizer.removeEventListener('pointermove',onMove);
        resizer.removeEventListener('pointerup',onUp);
        resizer.removeEventListener('pointercancel',onUp);
        save();
      };
      resizer.addEventListener('pointermove',onMove);
      resizer.addEventListener('pointerup',onUp);
      resizer.addEventListener('pointercancel',onUp);
    });
    const resetDrawerWidth = () => {
      state.drawerWidth = 0;
      document.body.style.removeProperty('--drawer-width');
      const scroller = $('sidebar')?.querySelector('.drawer-scroll');
      if (scroller && scroller.scrollWidth > scroller.clientWidth) {
        const currentW = $('sidebar').getBoundingClientRect().width;
        const needed = Math.ceil(currentW + (scroller.scrollWidth - scroller.clientWidth) + 8);
        applyWidth(Math.min(Math.max(260, needed), Math.max(360, Math.floor(window.innerWidth * 0.48))));
      }
      save();
    };
    resizer.addEventListener('dblclick', resetDrawerWidth);
    resizer.addEventListener('keydown',event => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        const currentW = state.drawerWidth >= 260 ? state.drawerWidth : $('sidebar').getBoundingClientRect().width;
        applyWidth(currentW + (event.key === 'ArrowLeft' ? 24 : -24));
        save();
      } else if (event.key === 'Home') {
        event.preventDefault();
        resetDrawerWidth();
      }
    });
  }
  {
    const stageEl = $('stage');
    let stageIdleTimer = 0;
    const isActiveVideo = () => (stageEl.classList.contains('is-playing-video') && !media.paused) || stageEl.classList.contains('is-playing-youtube');
    const wakeStageControls = () => {
      stageEl.classList.remove('stage-controls-idle');
      clearTimeout(stageIdleTimer);
      if (isActiveVideo() && !$('videoTools').matches(':popover-open')) {
        stageIdleTimer = setTimeout(() => {
          if (isActiveVideo() && !$('videoTools').matches(':popover-open')) {
            stageEl.classList.add('stage-controls-idle');
          }
        },2500);
      }
    };
    stageEl.addEventListener('pointermove',wakeStageControls);
    stageEl.addEventListener('pointerdown',wakeStageControls);
    stageEl.addEventListener('mouseleave',() => {
      if (isActiveVideo() && !$('videoTools').matches(':popover-open')) {
        stageEl.classList.add('stage-controls-idle');
      }
    });
    media.addEventListener('play',wakeStageControls);
    media.addEventListener('pause',() => { clearTimeout(stageIdleTimer); stageEl.classList.remove('stage-controls-idle'); });
    media.addEventListener('dblclick',() => { if (stageEl.classList.contains('is-playing-video')) $('stageFullscreen').click(); });
  }
  $('libraryAddFiles').onclick = () => open().catch(error => status(error.message));
  if ($('librarySort')) $('librarySort').onchange = () => { state.librarySort = value('librarySort'); renderLists(); save(); };
  if ($('librarySortDir')) $('librarySortDir').onclick = () => { state.librarySortDir = state.librarySortDir === 'desc' ? 'asc' : 'desc'; renderLists(); save(); };
  if ($('libraryFilterType')) $('libraryFilterType').onchange = () => { state.libraryFilterType = value('libraryFilterType'); renderLists(); save(); };
  if ($('libraryViewMode')) $('libraryViewMode').onchange = () => { state.libraryView = value('libraryViewMode'); renderLists(); save(); };
  if ($('libraryThumbSize')) $('libraryThumbSize').onchange = () => { state.libraryThumbSize = value('libraryThumbSize'); renderLists(); save(); };
  if ($('libraryInfoMode')) $('libraryInfoMode').onchange = () => { state.libraryInfoMode = value('libraryInfoMode'); renderLists(); save(); };
  if ($('queueViewMode')) $('queueViewMode').onchange = () => { state.queueViewMode = value('queueViewMode'); renderLists(); save(); };
  if ($('queueThumbSize')) $('queueThumbSize').onchange = () => { state.queueThumbSize = value('queueThumbSize'); renderLists(); save(); };
  if ($('queueInfoMode')) $('queueInfoMode').onchange = () => { state.queueInfoMode = value('queueInfoMode'); renderLists(); save(); };
  if ($('queueSort')) $('queueSort').onchange = () => {
    const mode = value('queueSort');
    if (!mode || state.queue.length < 2) { $('queueSort').value = ''; return; }
    const activeId = current?.id || state.queue[state.index];
    state.queue.sort((aId, bId) => {
      const a = items.get(aId), b = items.get(bId);
      if (mode === 'added') return ((b?.addedAt || 0) - (a?.addedAt || 0)) || itemName(aId).localeCompare(itemName(bId));
      if (mode === 'duration') return ((state.metadata[bId]?.duration || 0) - (state.metadata[aId]?.duration || 0)) || itemName(aId).localeCompare(itemName(bId));
      if (mode === 'ext') return (a?.ext || '').localeCompare(b?.ext || '') || itemName(aId).localeCompare(itemName(bId));
      return itemName(aId).localeCompare(itemName(bId));
    });
    if (activeId) state.index = state.queue.indexOf(activeId);
    $('queueSort').value = '';
    renderLists();
    save();
  };
  if ($('bulkSelectAll')) $('bulkSelectAll').onclick = () => { lastCatalogIds.forEach(id => selectedLibraryIds.add(id)); renderLists(); };
  if ($('bulkClear')) $('bulkClear').onclick = () => { selectedLibraryIds.clear(); renderLists(); };
  if ($('bulkAddQueue')) $('bulkAddQueue').onclick = () => { appendToQueue([...selectedLibraryIds]); selectedLibraryIds.clear(); renderLists(); };
  if ($('bulkAddPlaylist')) $('bulkAddPlaylist').onclick = async () => { await addIdsToPlaylist([...selectedLibraryIds]); selectedLibraryIds.clear(); renderLists(); };
  if ($('bulkRemove')) $('bulkRemove').onclick = async () => {
    const ids = [...selectedLibraryIds];
    if (!ids.length) return;
    if (!confirm(tr('選択した{count}件をライブラリから削除しますか？（元のファイルは削除しません）','Remove {count} selected items from the library? (Original files are not deleted)',{count:ids.length}))) return;
    for (const id of ids) await removeFromLibrary(id);
    selectedLibraryIds.clear();
    renderLists();
  };
  api.onLibraryUpdated?.(({added = [], files:all = []} = {}) => {
    for (const item of all) items.set(item.id,item);
    renderLists();
    if (added.length) {
      inspectCatalog(added);
      status(tr('監視フォルダから{count}件を追加しました。','Added {count} items from watch folders.',{count:added.length}),2600);
    }
  });
  $('themeToggle').onclick = () => { state.theme = nextTheme(); renderTheme(); save(true); };
  $('quickLanguage').onchange = () => { state.language = value('quickLanguage'); language(); save(); };
  $('mixMusic').oninput = () => { write('volume',value('mixMusic')); syncMixer(); updateAudio(); save(); };
  $('relaxScene').onchange = () => applyRelaxScene(value('relaxScene'));
  $('relaxSceneSave').onclick = () => saveRelaxScene();
  if ($('relaxSceneDelete')) $('relaxSceneDelete').onclick = () => deleteRelaxScene();
  const turnMixerOff = includeMusic => {
    if (includeMusic) write('volume',0);
    for (const id of mixerFields) write(id,0);
    if (rampingScheduler && rampingScheduler.status !== 'idle') rampingScheduler.reset();
    state.mixerMutes = {};
    $('relaxScene').value = '';
    syncRelaxSceneButtons();
    syncMixer(); updateAudio(); updateAmbience(); updateTone(); save();
    status(tr('ミキサーをすべてオフにしました。','All mixer channels are off.'),1800);
  };
  $('relaxAmbienceOff').onclick = () => turnMixerOff(false);
  $('relaxAllOff').onclick = () => turnMixerOff(true);
  document.querySelectorAll('[data-mixer-mute]').forEach(button => button.onclick = () => {
    state.mixerMutes ||= {};
    const mode = button.dataset.mixerMute;
    state.mixerMutes[mode] = !state.mixerMutes[mode];
    syncMixer(); updateAmbience(); updateTone(); save();
  });
  document.querySelectorAll('[data-sleep-preset]').forEach(button => button.onclick = () => { write('sleepMinutes',button.dataset.sleepPreset); save(); });
  document.addEventListener('click',event => { if (!$('fileMenu').contains(event.target)) $('fileMenu').open = false; });
  for (const id of fields) $(id).addEventListener('input',async () => {
    if (id === 'breathingPattern') syncCustomBreathing();
    if (meditationFields.includes(id)) {
      if (!['meditationMinutes','meditationGuideMinutes','meditationClosingMinutes','meditationGuideMinutesAdvanced','meditationClosingMinutesAdvanced'].includes(id)) {
        syncMeditationPresetSelect();
        syncLiveMeditationSession(id);
      }
    }
    if (id === 'gaplessToggle' && gapless?.active && !value(id)) { pausePlayback(); play(); }
    if ((id === 'tuning' || id === 'tuningMode') && gapless?.active && varispeedTuning()) { pausePlayback(); play(); }
    if (id === 'repeat' || id === 'tuning' || id === 'tuningMode') gapless?.schedule();
    if (id === 'fineSpeed') {
      if (!$('fineSpeed').validity.valid || !$('fineSpeed').value) return;
      setSpeed(value(id));
      rememberTrackSettings();
    }
    if (mixerFields.includes(id) && $('relaxScene')?.value) {
      $('relaxScene').value = '';
      syncRelaxSceneButtons();
    }
    if (id === 'volume' || mixerFields.includes(id)) syncMixer();
    if (mixerFields.includes(id) && (audio || (Number(value(id)) > 0 && await awakeAudio()))) {
      updateAmbience(); updateTone();
    }
    if (id === 'brainwaveOctave' || id === 'brainwaveDelta' || id === 'brainwaveToneShape' || id === 'brainwavePulseShape' || id === 'musicBwFollowPlay') updateTone();
    if (id === 'tuning' || id === 'tuningMode' || id === 'musicBwFollowTuning') {
      if (syncBrainwaveWithTuning()) updateTone();
    }
    updateAudio(); showCaption(); save();
  });
  for (const [id] of customBreathingFields) $(id).addEventListener('change', () => {
    write(id, breathingSeconds(id));
    save();
  });
  for (const btn of document.querySelectorAll('[data-profile]')) btn.onclick = () => applyOutputProfile(btn.dataset.profile);
  $('toneFrequency').addEventListener('input',() => {
    if (brainwaveMode() === 'binaural' && Number(value('toneFrequency')) > 600) write('brainwaveOctave',true);
    updateTone(); save();
  });
  for (const btn of document.querySelectorAll('[data-bw-mode]')) btn.onclick = () => {
    state.brainwaveMode = btn.dataset.bwMode;
    if (state.brainwaveMode === 'binaural' && Number(value('toneFrequency')) > 600) write('brainwaveOctave',true);
    updateTone(); save();
  };
  for (const btn of document.querySelectorAll('[data-bw-delta]')) btn.onclick = () => {
    write('brainwaveDelta',btn.dataset.bwDelta);
    updateTone(); save();
  };
  for (const btn of document.querySelectorAll('[data-bw-gain]')) btn.onclick = async () => {
    write('toneVolume',btn.dataset.bwGain);
    syncMixer();
    if (await awakeAudio()) updateTone();
    save();
  };
  $('brainwaveLrCheck').onclick = async () => {
    if (!await awakeAudio() || !audio?.brainwave) return;
    $('brainwaveLrCheck').disabled = true;
    status(tr('L → R チャンネルを確認中…','Checking L → R channels…'),2500);
    audio.brainwave.testChannels(() => { $('brainwaveLrCheck').disabled = false; });
  };
  rampingScheduler = new OnigiriRamping.RampingScheduler({
    engine: audio?.brainwave || null,
    onTick: renderRampingUI,
    onStateChange: () => { renderRampingUI(); updateTone(); },
    onComplete: ({endWithBell}) => {
      if (endWithBell && audio) sound(value('bellTone') ? Number(value('toneFrequency')) : 660, 1.4);
      updateTone();
      status(tr('周波数ランピングが完了しました。','Session ramping complete.'),3000);
    }
  });
  rampingScheduler.setCustomPresets(state.rampingPresets);
  renderRampingPresets();
  rampingScheduler.setPreset(value('rampingPreset') || 'deepMeditation');
  rampingScheduler.endWithBell = Boolean(value('rampingBell'));
  renderRampingUI();
  $('rampingPreset').onchange = () => { rampingScheduler.setPreset(value('rampingPreset')); save(); };
  $('rampingCreate').onclick = () => openRampingBuilder();
  $('rampingDelete').onclick = () => {
    const id = rampingScheduler.presetId;
    if (!rampingScheduler.preset?.custom) return;
    state.rampingPresets = (state.rampingPresets || []).filter(p => p.id !== id);
    rampingScheduler.setCustomPresets(state.rampingPresets);
    rampingScheduler.setPreset('deepMeditation');
    write('rampingPreset','deepMeditation');
    renderRampingPresets();
    save();
  };
  $('rampingBell').onchange = () => { rampingScheduler.endWithBell = Boolean(value('rampingBell')); save(); };
  const seekRampingFromEvent = event => {
    const rect = $('rampingGraph').getBoundingClientRect();
    if (!rect.width || !rampingScheduler.totalSec) return;
    const pad = 8 * (rect.width / 320);
    const frac = Math.min(1, Math.max(0, (event.clientX - rect.left - pad) / Math.max(1, rect.width - pad * 2)));
    rampingScheduler.seek(frac * rampingScheduler.totalSec);
  };
  let rampingDragging = false;
  $('rampingGraph').addEventListener('pointerdown',event => {
    rampingDragging = true;
    $('rampingGraph').setPointerCapture?.(event.pointerId);
    seekRampingFromEvent(event);
  });
  $('rampingGraph').addEventListener('pointermove',event => { if (rampingDragging) seekRampingFromEvent(event); });
  $('rampingGraph').addEventListener('pointerup',() => { rampingDragging = false; });
  $('rampingGraph').addEventListener('pointercancel',() => { rampingDragging = false; });
  $('rampingGraph').addEventListener('keydown',event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      const step = Math.max(5, Math.round(rampingScheduler.totalSec / 20));
      rampingScheduler.seek(rampingScheduler.currentElapsed() + (event.key === 'ArrowRight' ? step : -step));
    }
  });
  $('rampingStart').onclick = async () => {
    if (!await awakeAudio()) return;
    if (Number(value('toneVolume')) <= 0) write('toneVolume',.32);
    if (state?.mixerMutes?.tone) state.mixerMutes.tone = false;
    syncMixer();
    rampingScheduler.engine = audio.brainwave;
    const toneShape = value('brainwaveToneShape') === 'warm' ? 'warm' : 'sine';
    const pulseShape = value('brainwavePulseShape') === 'sharp' ? 'sharp' : 'soft';
    const gainLevel = Math.min(OnigiriBrainwave.MAX_SAFE_GAIN, Math.max(.02, Number(value('toneVolume')) * Number(value('mixerMaster')) * .5 * sleepFactor));
    rampingScheduler.updateControls({gainLevel,toneShape,pulseShape});
    if (rampingScheduler.status === 'paused') rampingScheduler.resume(gainLevel);
    else rampingScheduler.start(gainLevel);
    save();
  };
  $('rampingPause').onclick = () => rampingScheduler.pause();
  $('rampingReset').onclick = () => rampingScheduler.reset();
  $('musicBrainwaveToggle').onclick = async () => {
    if (!await awakeAudio()) return;
    const currentVol = Number(value('toneVolume'));
    if (currentVol > 0) {
      write('toneVolume',0);
    } else {
      if (brainwaveMode() === 'pure') state.brainwaveMode = 'isochronic';
      write('brainwaveDelta',value('musicBrainwavePreset') || 40);
      write('toneVolume',Number(value('musicBrainwaveVol')) || .2);
    }
    syncMixer(); updateTone(); save();
  };
  $('musicBrainwavePreset').onchange = async () => {
    write('brainwaveDelta',value('musicBrainwavePreset'));
    if (Number(value('toneVolume')) > 0 && await awakeAudio()) updateTone();
    else updateTone();
    save();
  };
  $('musicBrainwaveVol').oninput = async () => {
    write('toneVolume',value('musicBrainwaveVol'));
    syncMixer();
    if (Number(value('toneVolume')) > 0 && await awakeAudio()) updateTone();
    else updateTone();
    save();
  };
  $('musicBrainwaveDetails').onclick = () => { state.purpose = 'relax'; renderMode(); save(); };
  $('mixerMaster').addEventListener('input',() => { updateAmbience(); updateTone(); save(); });
  $('speed').onchange = () => { setSpeed(value('speed')); rememberTrackSettings(); save(); };
  $('seek').oninput = () => seek(value('seek'));
  {
    const previewEl = $('seekPreview');
    const thumbVideo = $('seekThumbVideo');
    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = 160; thumbCanvas.height = 90;
    thumbCanvas.className = 'seek-preview-thumb';
    thumbCanvas.hidden = true;
    const thumbCtx = thumbCanvas.getContext('2d');
    const previewLabel = document.createElement('span');
    previewEl.replaceChildren(thumbCanvas,previewLabel);
    let thumbSrc = '', thumbDebounce = 0, thumbTarget = -1;
    if (thumbVideo) {
      thumbVideo.addEventListener('seeked',() => {
        if (!thumbCtx || !thumbVideo.videoWidth) return;
        const scale = Math.min(thumbCanvas.width / thumbVideo.videoWidth, thumbCanvas.height / thumbVideo.videoHeight);
        const w = thumbVideo.videoWidth * scale, h = thumbVideo.videoHeight * scale;
        thumbCtx.fillStyle = '#000';
        thumbCtx.fillRect(0,0,thumbCanvas.width,thumbCanvas.height);
        thumbCtx.drawImage(thumbVideo,(thumbCanvas.width - w)/2,(thumbCanvas.height - h)/2,w,h);
        thumbCanvas.hidden = false;
      });
    }
    $('seek').onmousemove = event => {
      const duration = playbackLength();
      if (!(duration > 0) || !current || current.youtube) { previewEl.hidden = true; return; }
      const rect = $('seek').getBoundingClientRect();
      const ratio = limit((event.clientX - rect.left)/rect.width,0,1);
      const at = ratio * duration;
      const nearNote = state.notes.find(n => n.id === current.id && Math.abs(n.time - at) <= Math.max(2,duration*.015));
      previewLabel.textContent = clock(at) + (nearNote ? ' · '+nearNote.text : '');
      previewEl.style.left = (ratio*100)+'%';
      previewEl.hidden = false;
      const hasLocalVideo = Boolean(media.videoWidth > 0 && media.currentSrc && !current.youtube && thumbVideo);
      if (!hasLocalVideo) { thumbCanvas.hidden = true; return; }
      if (thumbSrc !== media.currentSrc) {
        thumbSrc = media.currentSrc;
        thumbCanvas.hidden = true;
        thumbVideo.src = thumbSrc;
      }
      if (Math.abs(at - thumbTarget) >= Math.max(.4,duration * .005)) {
        thumbTarget = at;
        clearTimeout(thumbDebounce);
        thumbDebounce = setTimeout(() => {
          if (thumbVideo.readyState >= 1 && !previewEl.hidden) {
            try { thumbVideo.currentTime = at; } catch {}
          }
        },80);
      }
    };
    $('seek').onmouseleave = () => { clearTimeout(thumbDebounce); previewEl.hidden = true; };
  }
  $('shortcutHelp').onclick = showShortcuts;
  if ($('commandPaletteBtn')) $('commandPaletteBtn').onclick = openCommandPalette;
  document.addEventListener('keydown',event => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      if (!$('modal').open) openCommandPalette();
    }
  });
  $('stagePip').onclick = togglePip;
  $('stageShot').onclick = takeScreenshot;
  $('videoMirror').onchange = $('videoBrightness').oninput = $('videoContrast').oninput = applyVideoTransform;
  if ($('videoSaturation')) $('videoSaturation').oninput = applyVideoTransform;
  if ($('videoZoom')) $('videoZoom').oninput = applyVideoTransform;
  if ($('videoAspect')) $('videoAspect').onchange = applyVideoTransform;
  $('videoRotate').onclick = () => { videoRotation = (videoRotation + 90) % 360; applyVideoTransform(); };
  $('videoReset').onclick = () => {
    $('videoMirror').checked = false;
    videoRotation = 0;
    $('videoBrightness').value = '1';
    $('videoContrast').value = '1';
    if ($('videoSaturation')) $('videoSaturation').value = '1';
    if ($('videoZoom')) $('videoZoom').value = '1';
    if ($('videoAspect')) $('videoAspect').value = 'auto';
    applyVideoTransform();
  };
  if ($('shadowingMode')) {
    $('shadowingMode').onchange = () => {
      state.shadowingMode = $('shadowingMode').checked;
      shadowingCue = null; shadowingPausedEnd = -1;
      save();
      status(state.shadowingMode ? tr('シャドーイング：1文ごとに一時停止します。','Shadowing: pauses after each subtitle line.') : tr('シャドーイングをオフにしました。','Shadowing disabled.'),2400);
    };
  }
  if ($('crossfadeSeconds')) {
    $('crossfadeSeconds').oninput = () => {
      state.crossfadeSeconds = limit(Number($('crossfadeSeconds').value) || 0,0,12);
      save();
    };
  }
  if ($('audioOutputDevice')) {
    $('audioOutputDevice').onchange = () => applyAudioOutputDevice($('audioOutputDevice').value,{autoProfile:true});
    navigator.mediaDevices?.addEventListener?.('devicechange',refreshAudioDevices);
  }
  if ($('autoDeviceProfile')) {
    $('autoDeviceProfile').onchange = () => {
      state.autoDeviceProfile = $('autoDeviceProfile').checked;
      save();
    };
  }
  navigator.mediaDevices?.addEventListener?.('devicechange',() => refreshAudioDevices());
  if ($('exportABClip')) {
    $('exportABClip').onclick = async () => {
      if (!current || current.youtube || current.url) { status(tr('ローカルファイル再生中のみ切り出せます。','Clip export is available for local files only.'),3000); return; }
      if (segment.length !== 2 || segment[1] <= segment[0]) { status(tr('先にA点とB点を設定してください。','Set both A and B points first.'),3000); return; }
      const btn = $('exportABClip');
      btn.disabled = true;
      status(tr('A–B区間を切り出しています…','Exporting A–B clip…'));
      try {
        const res = await api.exportClip({id:current.id,start:segment[0],end:segment[1],format:value('clipFormat') || 'mp3'});
        if (res?.output) status(tr('クリップを保存しました: ','Saved clip: ') + res.output,4500);
        else status('');
      } catch (error) {
        status(error.message,5000);
      } finally {
        btn.disabled = false;
      }
    };
  }
  if ($('miniPin')) {
    $('miniPin').onclick = () => {
      state.miniAlwaysOnTop = !(state.miniAlwaysOnTop !== false);
      syncMiniControls();
      if (mini) api.windowOptions?.({alwaysOnTop:state.miniAlwaysOnTop});
      save();
    };
  }
  if ($('miniOpacity')) {
    $('miniOpacity').oninput = () => {
      state.miniOpacity = limit(Number($('miniOpacity').value) || 1,.4,1);
      if (mini) api.windowOptions?.({opacity:state.miniOpacity});
      save();
    };
  }
  $('favoriteCurrent').onclick = () => { if (current) toggleFavorite(current.id); };
  const toggleViz = () => { state.visualizer = !(state.visualizer !== false); syncVisualizerVisibility(); save(); };
  $('toggleVisualizer').onclick = toggleViz;
  $('relaxToggleVisualizer').onclick = toggleViz;
  $('meditationToggleVisualizer').onclick = toggleViz;
  for (const id of ['musicVizStyle','relaxVizStyle','meditationVizStyle','vizFsStyle']) {
    $(id).onchange = () => {
      state.visualizerStyle = $(id).value;
      renderVisualizerStyleOptions();
      if (!visualizerFrame && state?.visualizer !== false) drawVisualizer();
      save();
    };
  }
  for (const id of ['visualizer','relaxVisualizer','meditationVisualizer']) {
    $(id)?.addEventListener('click',() => toggleVisualizerFullscreen(true));
  }
  $('fullscreenVisualizer')?.addEventListener('click',() => toggleVisualizerFullscreen(false));
  $('visualizerFullscreen')?.addEventListener('mousemove',showVisualizerHud);
  $('vizFsHud')?.addEventListener('click',event => event.stopPropagation());
  $('vizFsHud')?.addEventListener('pointerenter',() => { visualizerHudHover = true; showVisualizerHud(); });
  $('vizFsHud')?.addEventListener('pointerleave',() => { visualizerHudHover = false; showVisualizerHud(); });
  $('vizFsPrev').onclick = () => { jump(-1); syncVisualizerHud(); };
  $('vizFsPlay').onclick = () => { toggle(); syncVisualizerHud(); };
  $('vizFsNext').onclick = () => { jump(1); syncVisualizerHud(); };
  $('vizFsVolume').oninput = () => {
    write('volume',$('vizFsVolume').value);
    syncMixer(); updateAudio(); save();
  };
  $('vizFsClose').onclick = () => toggleVisualizerFullscreen(false);
  window.addEventListener('resize',sizeFullscreenVisualizer);
  renderVisualizerStyleOptions();
  $('queueFilter').oninput = $('libraryFilter').oninput = renderLists;
  $('importM3u').onclick = () => $('m3uFile').click();
  $('m3uFile').onchange = async event => {
    const file = event.target.files[0];
    event.target.value = '';
    if (file) await importM3u(file);
  };
  media.addEventListener('enterpictureinpicture',updateStageTools);
  media.addEventListener('leavepictureinpicture',updateStageTools);
  if ('mediaSession' in navigator) {
    const recentGlobal = () => Date.now() - lastGlobalMediaKeyAt < 300;
    const sessionActions = {
      play:() => {
        if (recentGlobal()) return;
        if (!current) {
          if (state.queue.length) { select(Math.max(0, state.index), {autoplay:true, manual:false}); return; }
          const first = items.values().next().value;
          if (first) enqueue([first], true);
          return;
        }
        if (!current.youtube && playbackPaused()) play();
      },
      pause:() => { if (!recentGlobal() && current && !current.youtube && !playbackPaused()) pausePlayback(); },
      previoustrack:() => { if (!recentGlobal()) jump(-1); },
      nexttrack:() => { if (!recentGlobal()) jump(1); },
      seekto:details => { if (current && !current.youtube && Number.isFinite(details?.seekTime)) seek(details.seekTime); }
    };
    for (const [name,handler] of Object.entries(sessionActions)) {
      try { navigator.mediaSession.setActionHandler(name,handler); } catch {}
    }
  }
  $('group').onchange = renderLists;
  $('presets').onchange = async () => {
    const key = value('presets');
    const preset = Object.hasOwn(state.presets || {}, key) ? state.presets[key] : null;
    if (!preset) { state.activePreset = ''; save(); return; }
    state.activePreset = key;
    useControls(preset);
    state.sound = OnigiriSound.migrate(preset.sound,preset.bass,preset.mid,preset.treble);
    soundPanel.replace(state.sound);
    syncOutputProfile();
  syncFavoriteButton();
  syncVisualizerVisibility();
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
  $('secondarySubtitleTrack').onchange = updateTextTrack;
  $('subtitleSize').onchange = () => { $('caption').dataset.size = value('subtitleSize') || 'medium'; save(); };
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
  $('quickBookmark').onclick = addBookmark;
  $('footerBookmark').onclick = addBookmark;
  if ($('footerShuffle')) $('footerShuffle').onclick = shuffleQueue;
  $('footerRepeat').onclick = () => {
    const choices = ['off','one','all'];
    write('repeat',choices[(choices.indexOf(value('repeat'))+1)%choices.length]);
    $('repeat').dispatchEvent(new Event('input',{bubbles:true}));
    $('repeat').dispatchEvent(new Event('change',{bubbles:true}));
    updateTime(); save();
  };
  wireStudio();
  document.addEventListener('dragover',event => { if (event.dataTransfer.types.includes('Files')) event.preventDefault(); });
  document.addEventListener('drop',async event => {
    if (!event.dataTransfer.files.length) return;
    event.preventDefault();
    try {
      const result = await api.drop({
        includeSubfolders:Boolean(state.folderIncludeSubfolders),
        maxFiles:Number.isFinite(Number(state.folderMaxFiles)) ? Number(state.folderMaxFiles) : 2000
      });
      const fileEntries = Array.isArray(result) ? result : (result?.fileEntries || []);
      const folderEntries = Array.isArray(result) ? [] : (result?.folderEntries || []);
      if (folderEntries.length) addFilesToLibrary(folderEntries);
      if (fileEntries.length) enqueue(fileEntries,fileEntries.length === 1);
      if (!fileEntries.length && !folderEntries.length) status(tr('対応するメディアファイルがありません。','No supported media files.'));
    } catch (error) { status(error.message); }
  });
  api.onPanicToggle?.(() => togglePanicMode());
  document.addEventListener('keydown',event => {
    if (panicActive) {
      event.preventDefault();
      event.stopPropagation();
      if (matchPanicShortcut(event)) togglePanicMode();
      return;
    }
    if ($('modal').open) return;
    if (matchPanicShortcut(event) && (!/INPUT|TEXTAREA|SELECT/.test(event.target.tagName) || event.ctrlKey || event.metaKey || event.altKey)) {
      event.preventDefault();
      togglePanicMode();
      return;
    }
    if (event.defaultPrevented) return;
    if (event.code === 'Escape' && !$('dimOverlay').hidden) {
      event.preventDefault();
      $('dimOverlay').hidden = true;
      $('darken')?.focus();
      return;
    }
    if (event.code === 'Escape' && fullScreen && !document.fullscreenElement && !document.querySelector(':popover-open') && $('dimOverlay').hidden) {
      event.preventDefault();
      api.fullscreen(false).catch(error => status(error.message));
      return;
    }
    if (/INPUT|BUTTON|SELECT|TEXTAREA/.test(event.target.tagName) && !(event.ctrlKey || event.metaKey || event.altKey)) return;
    const customAction = matchCustomShortcut(event);
    if (customAction) {
      event.preventDefault();
      runCustomShortcut(customAction);
      return;
    }
    if (/INPUT|BUTTON|SELECT|TEXTAREA/.test(event.target.tagName)) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.code === 'Space') { event.preventDefault(); toggle(); }
    if (event.code === 'ArrowLeft') { event.preventDefault(); if (current && !current.youtube) seek(playbackTime()-5); }
    if (event.code === 'ArrowRight') { event.preventDefault(); if (current && !current.youtube) seek(playbackTime()+5); }
    if (event.code === 'ArrowUp' || event.code === 'ArrowDown') {
      event.preventDefault();
      write('volume',limit(Number(value('volume'))+(event.code === 'ArrowUp' ? .05 : -.05),0,1));
      syncMixer(); updateAudio(); save();
    }
    if (event.code === 'KeyM') {
      const currentVol = Number(value('volume'));
      if (currentVol > 0) { state.mutedVolume = currentVol; write('volume',0); }
      else write('volume',state.mutedVolume || .75);
      syncMixer(); updateAudio(); save();
    }
    if (event.code === 'KeyF') { event.preventDefault(); api.fullscreen(!fullScreen).catch(error => status(error.message)); }
    if (event.code === 'BracketLeft' || event.code === 'BracketRight') {
      const nextRate = Number((limit(Number(value('fineSpeed'))+(event.code === 'BracketRight' ? .1 : -.1),.25,3)).toFixed(2));
      setSpeed(nextRate); rememberTrackSettings(); save();
      status(tr('再生速度: ','Speed: ')+nextRate+'×');
    }
    if (event.code === 'KeyR') replay();
    if (event.code === 'KeyB') { event.preventDefault(); addBookmark(); }
    if (event.code === 'KeyP') { event.preventDefault(); togglePip(); }
    if (event.code === 'KeyS') { event.preventDefault(); takeScreenshot(); }
    if (event.code === 'Comma' || event.code === 'Period') {
      if (current && !current.youtube) {
        event.preventDefault();
        if (!playbackPaused()) pausePlayback();
        seek(playbackTime() + (event.code === 'Period' ? 1/30 : -1/30));
      }
    }
    if (event.key === '?') { event.preventDefault(); showShortcuts(); }
    if (event.code === 'Escape') {
      $('dimOverlay').hidden = true;
      if (visualizerExpanded) toggleVisualizerFullscreen(false);
    }
  });
  media.addEventListener('ended',() => { rememberPosition(); save(); jump(1,true); });
  for (const type of ['timeupdate','play','pause','durationchange','ended','seeked','ratechange']) media.addEventListener(type,() => { updateTime(); syncVisualizerHud(); });
  for (const type of ['play','pause','seeked','ratechange']) media.addEventListener(type,() => publishHostState(true));
  for (const type of ['play','pause']) media.addEventListener(type,() => { if (value('musicBwFollowPlay')) updateTone(); });
  media.addEventListener('pause',() => { rememberPosition(); save(); });
  setInterval(() => { updateTime(); pollTimers(); },250);
  api.onControl(async ({action,value:argument,fromMediaKey}) => {
    if (fromMediaKey) lastGlobalMediaKeyAt = Date.now();
    if (action === 'volume') { write('volume',limit(argument,0,1)); syncMixer(); updateAudio(); save(); }
    else if (action === 'seek') seek(argument);
    else if (action === 'toggle') {
      if (current) toggle();
      else if (state.queue.length) select(Math.max(0, state.index), {autoplay:true});
    }
    else if (action === 'stop') stop();
    else if (action === 'previous') jump(-1);
    else if (action === 'next') jump(1);
    else if (action === 'speed') { setSpeed(limit(argument,.25,3)); rememberTrackSettings(); save(); }
    else if (action === 'subtitle') toggleSubtitles(Boolean(argument?.enabled));
    else if (action === 'selectTrack') { if (Number.isInteger(argument) && argument >= 0 && argument < state.queue.length) select(argument,{autoplay:true}); }
    else if (action === 'selectList') { if (Number.isInteger(argument) && state.lists[argument]) loadList(state.lists[argument].ids); }
    else if (action === 'tuning') {
      if (argument && typeof argument === 'object') {
        if (argument.preset !== undefined) write('tuning', String(argument.preset));
        if (Number.isFinite(Number(argument.hz))) write('tuningHz', String(limit(Number(argument.hz),400,466)));
        if (Number.isFinite(Number(argument.sourceHz))) write('tuningSourceHz', String(limit(Number(argument.sourceHz),400,466)));
        if (Number.isFinite(Number(argument.semitones))) write('tuningSemitones', String(limit(Number(argument.semitones),-12,12)));
        if (await awakeAudio()) updateAudio();
        save();
      } else {
        if (Number(argument) === 21.31) argument = 15.641287;
        write('tuning', String(argument));
        if (await awakeAudio()) updateAudio();
        save();
      }
    } else if (action === 'ambience') {
      const mode = argument?.mode, level = limit(argument?.volume ?? 0,0,1);
      state.mixerMutes ||= {};
      for (const name of ambienceModes) {
        write(name+'Volume',name === mode ? level : 0);
        if (name === mode && level > 0) state.mixerMutes[name] = false;
      }
      if (mode && mode !== 'off' && level > 0 && Number(value('mixerMaster')) <= 0) write('mixerMaster',1);
      syncMixer();
      if (await awakeAudio()) updateAmbience();
      save();
    } else if (action === 'sound') {
      state.sound = OnigiriSound.settings(argument);
      soundPanel.replace(state.sound);
      syncOutputProfile();
      syncFavoriteButton();
      syncVisualizerVisibility();
      if (await awakeAudio()) updateAudio();
      save();
    } else if (action === 'gearProfile') {
      state.gearSoundProfiles ||= {};
      const gName = typeof argument?.name === 'string' ? argument.name.trim().slice(0,60) : '';
      if (!gName || ['__proto__','constructor','prototype'].includes(gName)) return;
      if (argument?.op === 'save' && argument.sound) {
        state.gearSoundProfiles[gName] = {sound: OnigiriSound.settings(argument.sound)};
      } else if (argument?.op === 'delete' && Object.hasOwn(state.gearSoundProfiles, gName)) {
        delete state.gearSoundProfiles[gName];
      }
      soundPanel.setGearProfiles?.(state.gearSoundProfiles);
      save();
    } else if (action === 'sleep') {
      if (typeof argument?.finishTrack === 'boolean') write('finishTrack',argument.finishTrack);
      if (argument?.minutes !== undefined) {
        if (!argument.minutes) {
          timer = null; $('sleepStatus').value = ''; sleepFactor = 1;
          updateAudio(); updateAmbience(); updateTone(); gapless?.schedule();
          if (!session) api.awake(false);
        } else {
          write('sleepMinutes',limit(argument.minutes,.1,720));
          timer = {end:Date.now()+limit(argument.minutes,.1,720)*60000};
          api.awake(true); pollTimers();
        }
      }
      save();
    } else if (action === 'meditation') {
      const command = argument?.command;
      if (command === 'start') { if (!session) $('sessionStart').click(); }
      else if (command === 'pause') $('sessionPause').click();
      else if (command === 'extend') $('sessionExtend').click();
      else if (command === 'end') $('sessionEnd').click();
    } else if (action === 'workout') {
      const command = argument?.command;
      if (command === 'start') { if (!workoutSession) $('workoutStart').click(); }
      else if (command === 'pause') $('workoutPause').click();
      else if (command === 'skip') $('workoutSkip').click();
      else if (command === 'end') $('workoutEnd').click();
    } else if (action === 'repeat') {
      if (['off','one','all'].includes(argument)) {
        write('repeat',argument);
        $('repeat').dispatchEvent(new Event('input',{bubbles:true}));
        $('repeat').dispatchEvent(new Event('change',{bubbles:true}));
        updateTime(); save();
      }
    } else if (action === 'shuffleQueue') {
      shuffleQueue();
    } else if (action === 'addAllToQueue') {
      const allowedSet = Array.isArray(argument) ? new Set(argument) : null;
      const ids = [...items.values()].filter(item => !item.missing && (!allowedSet || allowedSet.has(item.id))).map(item => item.id);
      if (ids.length) appendToQueue(ids);
    } else if (action === 'purpose') {
      if (purposes.includes(argument)) {
        state.purpose = argument;
        renderMode();
        save();
      }
    }
    updateTime();
    publishHostState(true);
  });
}
(async () => {
  config = await api.initial();
  configVersion = config.version || configVersion;
  state = {...defaults,...config.options};
  state.meditationPresets = Array.isArray(state.meditationPresets) ? state.meditationPresets : [];
  state.meditationHistory = Array.isArray(state.meditationHistory) ? state.meditationHistory : [];
  state.workoutHistory = Array.isArray(state.workoutHistory) ? state.workoutHistory : [];
  state.mixerMutes = {...defaults.mixerMutes,...(config.options?.mixerMutes || {})};
  state.relaxScenes = Array.isArray(config.options?.relaxScenes) ? config.options.relaxScenes : [];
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
  if (!state.controls?.meditationMinutes) {
    for (const [id,setting] of Object.entries(meditationDefaults.breath1)) write(id,setting);
  }
  syncMeditationPhaseInputs();
  syncMeditationPresetSelect();
  renderMeditationChoices();
  renderWorkout();
  renderRelaxScenes();
  $('caption').dataset.size = value('subtitleSize') || 'medium';
  if (!toneFrequencies.includes(Number(value('toneFrequency')))) write('toneFrequency',528);
  $('toneName').textContent = value('toneFrequency')+' Hz';
  state.sound = OnigiriSound.migrate(state.sound,state.controls?.bass,state.controls?.mid,state.controls?.treble);
  soundPanel = mountSoundControls($('desktopSound'),state.sound,{
    translate:tr,
    gearProfiles:state.gearSoundProfiles || {},
    onSaveGearProfile: (name, prof, all) => {
      state.gearSoundProfiles = {...all};
      save();
      status(tr('機器プロファイルを保存しました: ', 'Saved gear profile: ') + name, 2000);
    },
    onDeleteGearProfile: (name, all) => {
      state.gearSoundProfiles = {...all};
      save();
      status(tr('機器プロファイルを削除しました: ', 'Deleted gear profile: ') + name, 2000);
    },
    onChange:profile => { state.sound = profile; syncOutputProfile(); updateAudio(); save(); },
    onLoadIR: async file => {
      try {
        const eng = await awakeAudio();
        if (!eng) return;
        const buf = await eng.context.decodeAudioData(await file.arrayBuffer());
        eng.setCustomIR(buf);
        state.sound = OnigiriSound.settings({...state.sound, irEnabled:true, irName:file.name});
        soundPanel.replace(state.sound);
        updateAudio(); save();
        status(tr('IRを読み込みました: ','Loaded IR: ') + file.name, 2200);
      } catch (err) {
        status(tr('IRの読み込みに失敗しました','Failed to load IR') + ': ' + err.message);
      }
    },
    onClearIR: () => { audio?.setCustomIR?.(null); },
    onApplyA4: (hz) => {
      if (!Number.isFinite(hz) || hz < 400 || hz > 466) return;
      write('tuning', 'custom');
      write('tuningHz', hz.toFixed(1));
      updateAudio(); save();
      status(tr('検出された A4 に調律を適用しました: ', 'Applied detected A4 tuning: ') + hz.toFixed(1) + ' Hz', 2200);
    },
    onABToggle: (isBypass, profile) => {
      if (!audio) return;
      if (!profile.gainMatchAB) { audio.setGainMatchOffset?.(0); return; }
      const meters = audio.getMeters();
      if (isBypass) {
        abLastLufs = meters.lufsM > -65 ? meters.lufsM : null;
        setTimeout(() => {
          if (!audio || !soundPanel?.isABBypass?.()) return;
          const after = audio.getMeters();
          if (abLastLufs !== null && after.lufsM > -65) {
            audio.setGainMatchOffset?.(Math.max(-12, Math.min(12, abLastLufs - after.lufsM)));
          }
        }, 120);
      } else {
        audio.setGainMatchOffset?.(0);
      }
    },
    onOpenABX: () => {
      let xIsA = Math.random() < 0.5, trials = 0, correct = 0, mode = 'eq';
      const applyChoice = (isA) => {
        if (mode === 'eq') {
          if (audio) audio.setSound(isA ? state.sound : OnigiriSound.settings({...state.sound, pureDirect:true}));
        } else {
          write('tuning', isA ? '0' : '-31.77');
          updateAudio();
        }
      };
      const box = element('div', null, 'abx-dialog');
      const modeSel = document.createElement('select');
      modeSel.append(new Option(tr('比較: 現在の音質 (A) vs Pure Direct (B)','Compare: Current DSP (A) vs Pure Direct (B)'),'eq'));
      modeSel.append(new Option(tr('比較: A4 = 440 Hz (A) vs 432 Hz (B)','Compare: A4 = 440 Hz (A) vs 432 Hz (B)'),'tuning'));
      modeSel.onchange = () => { mode = modeSel.value; trials = 0; correct = 0; xIsA = Math.random() < 0.5; renderAbx(); };
      const statsOut = element('output', '', 'abx-stats');
      const rowPlay = element('div', null, 'row');
      const btnA = button('Play A', () => applyChoice(true));
      const btnB = button('Play B', () => applyChoice(false));
      const btnX = button('Play X (?)', () => applyChoice(xIsA));
      rowPlay.append(btnA, btnB, btnX);
      const rowGuess = element('div', null, 'row');
      const guess = (pickedA) => {
        trials++;
        if (pickedA === xIsA) correct++;
        xIsA = Math.random() < 0.5;
        renderAbx();
      };
      rowGuess.append(button(tr('X は A','X is A'), () => guess(true)), button(tr('X は B','X is B'), () => guess(false)));
      const renderAbx = () => {
        const pct = trials ? Math.round((correct / trials) * 100) : 0;
        statsOut.textContent = tr(`試行: ${trials} 回 · 正解: ${correct} 回 (${pct}%)`,`Trials: ${trials} · Correct: ${correct} (${pct}%)`);
      };
      renderAbx();
      box.append(modeSel, rowPlay, rowGuess, statsOut);
      modal(tr('ブラインド ABX テスト','Blind ABX Test'), box).finally(() => updateAudio());
    }
  });
  $('detectA4Btn')?.addEventListener('click', () => { detectTrackA4(); });
  $('saveDeviceProfileBtn')?.addEventListener('click', () => {
    const devKey = state.audioDeviceId || 'default';
    state.deviceSoundProfiles ||= {};
    state.deviceSoundProfiles[devKey] = {
      sound:OnigiriSound.settings(state.sound),
      tuning:value('tuning'),
      tuningHz:Number(value('tuningHz') || 440),
      maxVolume:Number(value('volume'))
    };
    save();
    status(tr('現在の出力デバイスに音質プロファイルを記憶しました','Saved sound profile for current output device'), 2400);
  });
  $('saveTrackSoundBtn')?.addEventListener('click', () => {
    if (!current) return;
    state.trackSoundMemory ||= {};
    state.trackSoundMemory[current.id] = {sound:OnigiriSound.settings(state.sound), tuning:value('tuning'), tuningHz:value('tuningHz'), tuningSemitones:value('tuningSemitones')};
    save();
    status(tr('この曲に音質・調律を記憶しました','Saved sound & tuning for this track'), 2200);
  });
  $('saveAlbumSoundBtn')?.addEventListener('click', () => {
    if (!current) return;
    const albumKey = state?.metadata?.[current.id]?.album || current.album || '';
    if (!albumKey) { status(tr('アルバム情報がありません','No album metadata'), 2200); return; }
    state.albumSoundMemory ||= {};
    state.albumSoundMemory[albumKey] = {sound:OnigiriSound.settings(state.sound), tuning:value('tuning'), tuningHz:value('tuningHz'), tuningSemitones:value('tuningSemitones')};
    save();
    status(tr('このアルバムに音質・調律を記憶しました','Saved sound & tuning for this album'), 2200);
  });
  $('clearTrackSoundBtn')?.addEventListener('click', () => {
    if (!current) return;
    if (state.trackSoundMemory) delete state.trackSoundMemory[current.id];
    const albumKey = state?.metadata?.[current.id]?.album || current.album || '';
    if (albumKey && state.albumSoundMemory) delete state.albumSoundMemory[albumKey];
    save();
    status(tr('曲・アルバム別の音質記憶を解除しました','Cleared track/album sound memory'), 2200);
  });
  setInterval(() => {
    if (!audio || state?.tab !== 'audio') return;
    const preBins = new Uint8Array(audio.preAnalyser.frequencyBinCount);
    const postBins = new Uint8Array(audio.analyser.frequencyBinCount);
    const gonioSamples = new Float32Array(128);
    audio.preAnalyser.getByteFrequencyData(preBins);
    audio.analyser.getByteFrequencyData(postBins);
    audio.signalAnalyser.getFloatTimeDomainData(gonioSamples);
    soundPanel?.updateTelemetry({
      signalPath:audio.getSignalPath({
        sourceRate:trackInfo.get(current?.id)?.audio?.[0]?.sampleRate || audio.context.sampleRate,
        deviceLabel:$('audioOutputDevice')?.selectedOptions?.[0]?.textContent || 'System default'
      }),
      meters:audio.getMeters(),
      preBins,
      postBins,
      sampleRate:audio.context.sampleRate,
      gonioSamples
    });
  }, 85);
  syncOutputProfile();
  syncFavoriteButton();
  syncVisualizerVisibility();
  if ($('librarySort') && state.librarySort) $('librarySort').value = state.librarySort;
  if ($('libraryFilterType') && state.libraryFilterType) $('libraryFilterType').value = state.libraryFilterType;
  if ($('libraryViewMode') && state.libraryView) $('libraryViewMode').value = state.libraryView;
  if ($('libraryThumbSize') && state.libraryThumbSize) $('libraryThumbSize').value = state.libraryThumbSize;
  if ($('libraryInfoMode') && state.libraryInfoMode) $('libraryInfoMode').value = state.libraryInfoMode;
  if ($('queueViewMode') && state.queueViewMode) $('queueViewMode').value = state.queueViewMode;
  if ($('queueThumbSize') && state.queueThumbSize) $('queueThumbSize').value = state.queueThumbSize;
  if ($('queueInfoMode') && state.queueInfoMode) $('queueInfoMode').value = state.queueInfoMode;
  if (isAutoMediaMode()) applyAutoModeLibrary();
  if ($('crossfadeSeconds')) $('crossfadeSeconds').value = String(state.crossfadeSeconds || 0);
  if ($('shadowingMode')) $('shadowingMode').checked = Boolean(state.shadowingMode);
  if ($('autoDeviceProfile')) $('autoDeviceProfile').checked = Boolean(state.autoDeviceProfile);
  syncMiniControls();
  refreshAudioDevices().then(() => { if (state.audioDeviceId) applyAudioOutputDevice(state.audioDeviceId,{autoProfile:false}); });
  setSpeed(value('fineSpeed'));
  if (state.complexity === 'advanced') document.querySelector('.audio-extra').open = true;
  wire();
  language();
  updateAudio();
  updateTone();
  if (state.index >= 0 && state.queue[state.index]) {
    await select(state.index,{autoplay:Boolean(state.autoResumeOnLaunch),manual:false});
    if (!state.autoResumeOnLaunch) primeMediaSession();
  } else if (state.queue.length) {
    await select(0,{autoplay:Boolean(state.autoResumeOnLaunch),manual:false});
    if (!state.autoResumeOnLaunch) primeMediaSession();
  } else if (items.size) {
    if (state.autoResumeOnLaunch) {
      const first = items.values().next().value;
      if (first) enqueue([first], true);
    } else {
      primeMediaSession();
    }
  }
})().catch(error => status(error.message));
