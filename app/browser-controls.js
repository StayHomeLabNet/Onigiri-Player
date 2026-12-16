'use strict';
function mountBrowserVideoControls({stage,media,translate:tr,getSpeed,setSpeed,togglePlay,isVisible,formatTime}) {
  const root = document.createElement('div');
  root.className = 'browser-video-controls'; root.hidden = true;
  const top = document.createElement('div'); top.className = 'browser-video-top';
  const bottom = document.createElement('div'); bottom.className = 'browser-video-bottom';
  const row = document.createElement('div'); row.className = 'browser-video-buttons';
  const panel = document.createElement('div'); panel.className = 'browser-video-settings'; panel.id = 'browserVideoSettings'; panel.hidden = true;
  const button = (id,text,action,parent = row) => {
    const node = document.createElement('button'); node.type = 'button'; node.id = id; node.textContent = text;
    node.onclick = action; parent.append(node); return node;
  };
  const field = id => {
    const label = document.createElement('label'), title = document.createElement('span'), select = document.createElement('select');
    select.id = id; label.append(title,select); panel.append(label); return {label,title,select};
  };
  const play = button('browserVideoPlay','▶',togglePlay);
  const seekBy = delta => {
    if (media.readyState < 1) return;
    const end = Number.isFinite(media.duration) ? media.duration : Number.MAX_SAFE_INTEGER;
    try { media.currentTime = Math.max(0,Math.min(end,media.currentTime+delta)); } catch {}
  };
  const back = button('browserVideoBack','−10',()=>seekBy(-10));
  const forward = button('browserVideoForward','+10',()=>seekBy(10));
  const clock = document.createElement('output'); clock.className = 'browser-video-clock'; row.append(clock);
  const menu = button('browserVideoMenu','⚙',()=>{
    panel.hidden = !panel.hidden; menu.setAttribute('aria-expanded',String(!panel.hidden));
    if (!panel.hidden) speed.select.focus();
  });
  menu.setAttribute('aria-controls',panel.id); menu.setAttribute('aria-expanded','false');
  const seek = document.createElement('input'); seek.id = 'browserVideoSeek'; seek.type = 'range'; seek.min = '0'; seek.max = '1'; seek.step = '.1'; seek.value = '0';
  let draggingSeek = false;
  const endSeekDrag = () => { draggingSeek = false; };
  seek.addEventListener('pointerdown',() => { draggingSeek = true; });
  for (const event of ['pointerup','pointercancel','change','blur']) seek.addEventListener(event,endSeekDrag);
  seek.oninput = () => {
    const duration = Number.isFinite(media.duration) ? media.duration : 0;
    const target = Math.min(duration || 0,Math.max(0,Number(seek.value) || 0));
    if (media.readyState >= 1 && duration > 0) media.currentTime = target;
    clock.value = formatTime(target)+' / '+formatTime(duration);
  };
  bottom.append(row,seek);
  const mute = button('browserVideoMute','🔊',()=>{
    if (media.muted || media.volume === 0) {media.muted = false;if (media.volume === 0) media.volume = 1;}
    else media.muted = true;
  },top);
  const pip = button('browserVideoPip','▣',async ()=>{
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else if (media.requestPictureInPicture && document.pictureInPictureEnabled) await media.requestPictureInPicture();
      else if (media.webkitSetPresentationMode) media.webkitSetPresentationMode(media.webkitPresentationMode === 'picture-in-picture' ? 'inline' : 'picture-in-picture');
    } catch {}
  },top);
  const expanded = () => document.fullscreenElement === stage || stage.classList.contains('browser-video-expanded');
  const leaveExpanded = async () => {
    if (document.fullscreenElement === stage) { try { await document.exitFullscreen(); } catch {} }
    stage.classList.remove('browser-video-expanded'); document.body.classList.remove('browser-video-expanded-page');
  };
  const fullscreen = button('browserVideoFullscreen','⛶',async ()=>{
    if (expanded()) await leaveExpanded();
    else {
      let entered = false;
      if (stage.requestFullscreen && document.fullscreenEnabled) {
        try { await stage.requestFullscreen(); entered = true; } catch {}
      }
      if (!entered) {
        // Keep HTML controls on iPhones without element fullscreen. Entering
        // native video fullscreen would restore Safari's fixed speed menu.
        stage.classList.add('browser-video-expanded'); document.body.classList.add('browser-video-expanded-page');
      }
    }
    update();
  },top);
  const speed = field('browserVideoSpeed');
  for (const rate of [.25,.5,.75,1,1.25,1.5,2,2.5,3]) speed.select.append(new Option(rate+'×',String(rate)));
  speed.select.onchange = () => {setSpeed(Number(speed.select.value));update();};
  const subtitles = field('browserVideoSubtitles'), chapters = field('browserVideoChapters'), audio = field('browserVideoAudio');
  let subtitleTracks = [], chapterCues = [], audioTracks = [];
  const refreshTracks = () => {
    const tracks = Array.from(media.textTracks || []);
    subtitleTracks = tracks.filter(track=>['subtitles','captions'].includes(track.kind));
    subtitles.select.replaceChildren(new Option(tr('オフ','Off'),''),...subtitleTracks.map((track,i)=>new Option(track.label || track.language || String(i+1),String(i))));
    subtitles.label.hidden = !subtitleTracks.length;
    subtitles.select.value = String(subtitleTracks.findIndex(track=>track.mode === 'showing')).replace('-1','');
    const chapterTracks = tracks.filter(track=>track.kind === 'chapters');
    for (const track of chapterTracks) if (track.mode === 'disabled') track.mode = 'hidden';
    chapterCues = chapterTracks.flatMap(track=>Array.from(track.cues || [])).sort((a,b)=>a.startTime-b.startTime).slice(0,1000);
    chapters.select.replaceChildren(new Option('—',''),...chapterCues.map((cue,i)=>new Option(cue.text || formatTime(cue.startTime),String(i))));
    chapters.label.hidden = !chapterCues.length;
    audioTracks = Array.from(media.audioTracks || []);
    audio.select.replaceChildren(...audioTracks.map((track,i)=>new Option(track.label || track.language || String(i+1),String(i))));
    audio.select.value = String(audioTracks.findIndex(track=>track.enabled)); audio.label.hidden = audioTracks.length < 2;
  };
  subtitles.select.onchange = () => subtitleTracks.forEach((track,i)=>{track.mode = String(i) === subtitles.select.value ? 'showing' : 'disabled';});
  chapters.select.onchange = () => {const cue = chapterCues[Number(chapters.select.value)]; if (chapters.select.value !== '' && cue) media.currentTime = cue.startTime;};
  audio.select.onchange = () => audioTracks.forEach((track,i)=>{track.enabled = String(i) === audio.select.value;});
  function update() {
    const visible = isVisible() && Boolean(media.getAttribute('src')) && !media.hidden;
    root.hidden = !visible;
    if (!visible) {panel.hidden = true; menu.setAttribute('aria-expanded','false'); if (expanded()) leaveExpanded();}
    play.textContent = media.paused || media.ended ? '▶' : '⏸';
    play.setAttribute('aria-label',tr(media.paused ? '再生' : '一時停止',media.paused ? 'Play' : 'Pause'));
    const duration = Number.isFinite(media.duration) ? media.duration : 0;
    seek.disabled = duration <= 0; seek.max = String(duration || 1);
    if (!draggingSeek) {
      seek.value = String(media.currentTime || 0);
      clock.value = formatTime(media.currentTime)+' / '+formatTime(duration);
    }
    const rate = Number(getSpeed());
    if (!Array.from(speed.select.options).some(option=>Number(option.value) === rate)) speed.select.append(new Option(rate+'×',String(rate)));
    speed.select.value = String(rate);
    menu.textContent = rate+'× ⚙';
    const muted = media.muted || media.volume === 0;
    mute.textContent = muted ? '🔇' : '🔊'; mute.setAttribute('aria-pressed',String(muted));
    pip.hidden = !(media.videoWidth > 0 && ((document.pictureInPictureEnabled && media.requestPictureInPicture) || media.webkitSupportsPresentationMode?.('picture-in-picture')));
    fullscreen.setAttribute('aria-label',expanded() ? tr('全画面を終了','Exit fullscreen') : tr('全画面','Fullscreen'));
    fullscreen.setAttribute('aria-pressed',String(expanded()));
  }
  function relabel() {
    menu.setAttribute('aria-label',tr('動画の設定・再生速度','Video settings / playback speed'));
    seek.setAttribute('aria-label',tr('再生位置','Position'));
    back.setAttribute('aria-label',tr('10秒戻る','Back 10 seconds')); forward.setAttribute('aria-label',tr('10秒進む','Forward 10 seconds'));
    mute.setAttribute('aria-label',tr('ミュート切替','Toggle mute')); pip.setAttribute('aria-label',tr('ピクチャーインピクチャー','Picture in picture'));
    speed.title.textContent = tr('再生速度','Playback Speed'); subtitles.title.textContent = tr('字幕','Subtitles');
    chapters.title.textContent = tr('チャプター','Chapters'); audio.title.textContent = tr('音声トラック','Audio track');
    refreshTracks(); update();
  }
  root.append(top,bottom,panel); stage.append(root);
  for (const event of ['play','pause','ended','timeupdate','durationchange','volumechange','ratechange','emptied','loadedmetadata']) media.addEventListener(event,update);
  for (const event of ['loadedmetadata','loadeddata']) media.addEventListener(event,refreshTracks);
  for (const event of ['addtrack','removetrack','change']) media.textTracks?.addEventListener(event,refreshTracks);
  for (const event of ['addtrack','removetrack','change']) media.audioTracks?.addEventListener(event,refreshTracks);
  stage.addEventListener('load',refreshTracks,true);
  document.addEventListener('fullscreenchange',update);
  document.addEventListener('keydown',event=>{
    if (event.key === 'Escape') {panel.hidden = true;menu.setAttribute('aria-expanded','false');leaveExpanded();update();}
  });
  document.addEventListener('pointerdown',event=>{
    if (!panel.hidden && !panel.contains(event.target) && !menu.contains(event.target)) {panel.hidden = true;menu.setAttribute('aria-expanded','false');}
  });
  media.controls = false;
  relabel();
  return {update,relabel};
}
