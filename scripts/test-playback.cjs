const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const player = fs.readFileSync(require.resolve('../app/player.js'),'utf8');
const browser = fs.readFileSync(require.resolve('../app/browser.js'),'utf8');
test('hidden browser track changes do not wait for suspended animation frames',async () => {
  const code = browser.slice(browser.indexOf('async function fadeTrack()'),browser.indexOf('function attachSubtitles('));
  const context = {fade:null,media:{paused:false},document:{hidden:true},requestAnimationFrame:()=>{throw Error('Hidden tabs do not deliver frames');}};
  vm.runInNewContext(code,context);
  await context.fadeTrack();
});

test('smart speed never slows a configured rate and stays within 3x',() => {
  const code = player.slice(player.indexOf('function pollSmartSpeed()'),player.indexOf('function updateTime()'));
  for (const rate of [.5,1,2,2.5,3]) {
    const context = {value:id => id === 'fineSpeed' ? rate : true,current:{},playbackPaused:() => false,
      replayRate:null,gapless:null,audio:{signalAnalyser:{fftSize:4,getByteTimeDomainData:a=>a.fill(128)}},
      smartSamples:null,smartBoosted:false,smartSilenceCount:0,Uint8Array,
      limit:(v,min,max)=>Math.min(max,Math.max(min,Number(v))),media:{playbackRate:rate},setSourceRate:()=>{}};
    vm.runInNewContext(code+';pollSmartSpeed();pollSmartSpeed();',context);
    assert.ok(context.media.playbackRate >= rate);
    assert.ok(context.media.playbackRate <= 3);
  }
});

test('native browser rate changes persist and become the default for the next source',() => {
  const select = {value:'1',options:[{value:'1'},{value:'.5'},{value:'3'}],append(option){this.options.push(option);}};
  const context = {$:()=>select,document:{createElement:()=>({})},
    media:{playbackRate:2.5,defaultPlaybackRate:1,readyState:1,getAttribute:()=>'/media/one'},
    saves:0,savePreferences(){this.saves++;},updateMediaSession:()=>{}};
  context.savePreferences = () => context.saves++;
  const helpers = browser.slice(browser.indexOf('function speedOption('),browser.indexOf('try { preference'));
  const handler = browser.match(/media.onratechange = \(\) => \{([\s\S]*?)\n\};/)[0];
  vm.runInNewContext(helpers+handler+';media.onratechange();',context);
  assert.equal(select.value,'2.5');
  assert.equal(context.media.defaultPlaybackRate,2.5);
  assert.equal(context.saves,1);
  context.media.playbackRate = 1;
  vm.runInNewContext('applyPlaybackSpeed()',context);
  assert.equal(context.media.playbackRate,2.5);
  context.media.readyState = 0;
  context.media.playbackRate = 1;
  context.media.onratechange();
  assert.equal(select.value,'2.5','ignore resets before metadata');
});

test('URL, clipboard, and shortened YouTube URL parsing handles all formats',async () => {
  const {resolveShortUrl,isPrivateIp} = require('../app/services.cjs');
  const start = player.indexOf('const youtubeHosts = new Set(');
  const end = player.indexOf('function qrImage(');
  const code = player.slice(start,end);
  const enqueued = [];
  let purpose = 'music', rendered = 0, lastStatus = '';
  const context = {
    URL,
    crypto:{randomUUID:() => 'uuid-1'},
    state:{purpose:'music',external:{}},
    api:{
      readClipboard:async () => '',
      resolveUrl:async u => {
        if (u.startsWith('https://bit.ly/ytshort')) return 'https://youtu.be/FmBVUdu5y8M?si=xyz';
        if (u.startsWith('http://t.co/abc') || u.startsWith('https://t.co/abc')) return 'https://www.youtube.com/watch?v=FmBVUdu5y8M';
        if (u.startsWith('https://custom.short/clip')) return 'https://cdn.example.com/audio.mp3';
        return u;
      }
    },
    renderMode:() => { rendered++; },
    enqueue:list => { enqueued.push(...list); },
    status:msg => { lastStatus = msg; },
    tr:(ja) => ja,
    navigator:{}
  };
  vm.runInNewContext(code,context);

  // Direct shortened YouTube URLs including trailing '?'
  for (const input of [
    'https://youtu.be/FmBVUdu5y8M?',
    'https://youtu.be/FmBVUdu5y8M?si=share123',
    'http://youtu.be/FmBVUdu5y8M',
    'youtu.be/FmBVUdu5y8M',
    'https://y2u.be/FmBVUdu5y8M',
    'https://music.youtube.com/watch?v=FmBVUdu5y8M',
    'https://www.youtube.com/shorts/FmBVUdu5y8M?feature=share',
    'https://www.youtube.com/live/FmBVUdu5y8M',
    'https://www.youtube.com/attribution_link?u=%2Fwatch%3Fv%3DFmBVUdu5y8M%26feature%3Dshare',
    'https://www.google.com/url?q=https://youtu.be/FmBVUdu5y8M'
  ]) {
    const before = enqueued.length;
    assert.equal(context.playUrl(input),true,`playUrl should accept ${input}`);
    assert.equal(enqueued[before].youtube,'FmBVUdu5y8M',`parsed ID for ${input}`);
  }
  assert.equal(context.state.purpose,'video','switches to video mode for YouTube playback');
  assert.ok(rendered > 0);

  // Clipboard extraction from surrounding Japanese/English text & zero-width chars
  assert.equal(context.extractClipboardUrl('おすすめ動画「https://youtu.be/FmBVUdu5y8M?」を見て'), 'https://youtu.be/FmBVUdu5y8M?');
  assert.equal(context.extractClipboardUrl('https://youtu.be/FmBVUdu5y8M\u200B'), 'https://youtu.be/FmBVUdu5y8M');
  assert.equal(context.extractClipboardUrl('リンク: bit.ly/ytshort です'), 'bit.ly/ytshort');
  assert.equal(context.extractClipboardUrl('タイトル cdn.example.com/audio.mp3'), 'cdn.example.com/audio.mp3');
  assert.equal(context.extractClipboardUrl('http://t.co/abc'), 'http://t.co/abc');

  // Fallback to navigator.clipboard when api.readClipboard returns empty
  context.navigator.clipboard = { readText: async () => 'https://youtu.be/FmBVUdu5y8M?' };
  const beforeFallback = enqueued.length;
  assert.equal(await context.playClipboardUrl(), true);
  assert.equal(enqueued[beforeFallback].youtube, 'FmBVUdu5y8M');

  // Non-YouTube plain HTTP remains rejected
  assert.equal(context.playUrl('http://example.com/video.mp4'),false);
  assert.equal(await context.playUrlSmart('http://example.com/video.mp4'),false);

  // Shortened URL resolution via playUrlSmart
  const beforeBitly = enqueued.length;
  assert.equal(await context.playUrlSmart('bit.ly/ytshort'),true);
  assert.equal(enqueued[beforeBitly].youtube,'FmBVUdu5y8M');
  const beforeTco = enqueued.length;
  assert.equal(await context.playUrlSmart('http://t.co/abc'),true);
  assert.equal(enqueued[beforeTco].youtube,'FmBVUdu5y8M');
  const beforeCustom = enqueued.length;
  assert.equal(await context.playUrlSmart('https://custom.short/clip'),true);
  assert.equal(enqueued[beforeCustom].url,'https://cdn.example.com/audio.mp3');

  // Server-side resolveShortUrl tests (302 redirect, HTML meta refresh, and SSRF protection)
  assert.equal(isPrivateIp('127.0.0.1'),true);
  assert.equal(isPrivateIp('192.168.1.1'),true);
  assert.equal(isPrivateIp('93.184.216.34'),false);
  const resolved = await resolveShortUrl('https://bit.ly/demo',{
    lookup:async () => [{address:'93.184.216.34',family:4}],
    fetchImpl:async (url,{method}) => {
      if (url === 'https://bit.ly/demo') return new Response(null,{status:302,headers:{location:'https://t.co/step2'}});
      if (url === 'https://t.co/step2' && method === 'HEAD') return new Response(null,{status:405});
      if (url === 'https://t.co/step2' && method === 'GET') {
        return new Response('<meta http-equiv="refresh" content="0;url=https://youtu.be/FmBVUdu5y8M">',
          {status:200,headers:{'content-type':'text/html; charset=utf-8'}});
      }
      return new Response(null,{status:200,headers:{'content-type':'text/html'}});
    }
  });
  assert.equal(resolved,'https://youtu.be/FmBVUdu5y8M');

  await assert.rejects(() => resolveShortUrl('http://127.0.0.1/secret'),/Private|Unsupported/);
});

test('openFiles menu item and registerFolder subfolder/maxFiles options',async () => {
  const os = require('node:os');
  const path = require('node:path');
  const fsp = require('node:fs/promises');
  const html = fs.readFileSync(require.resolve('../app/index.html'),'utf8');
  assert.match(html,/<button id="openFiles" data-en="Open files">/);
  const mainSrc = fs.readFileSync(require.resolve('../app/main.cjs'),'utf8');
  const fnStart = mainSrc.indexOf('async function registerFolder(');
  const fnEnd = mainSrc.indexOf('const interfaces =');
  const tmpRoot = await fsp.mkdtemp(path.join(os.tmpdir(),'onigiri-folder-test-'));
  try {
    await fsp.mkdir(path.join(tmpRoot,'sub'));
    await fsp.writeFile(path.join(tmpRoot,'a.mp3'),'');
    await fsp.writeFile(path.join(tmpRoot,'b.mp4'),'');
    await fsp.writeFile(path.join(tmpRoot,'ignore.txt'),'');
    await fsp.writeFile(path.join(tmpRoot,'sub','c.flac'),'');

    const ctx = {
      fs:fsp,
      path,
      mediaExtensions:['mp3','mp4','flac','wav'],
      register:(paths,root) => ({paths,root})
    };
    vm.runInNewContext(mainSrc.slice(fnStart,fnEnd),ctx);

    const flat = await ctx.registerFolder(tmpRoot);
    assert.deepEqual(Array.from(flat.paths),[path.join(tmpRoot,'a.mp3'),path.join(tmpRoot,'b.mp4')]);

    const recursive = await ctx.registerFolder(tmpRoot,{includeSubfolders:true});
    assert.deepEqual(Array.from(recursive.paths),[
      path.join(tmpRoot,'a.mp3'),
      path.join(tmpRoot,'b.mp4'),
      path.join(tmpRoot,'sub','c.flac')
    ]);

    const limited = await ctx.registerFolder(tmpRoot,{includeSubfolders:true,maxFiles:2});
    assert.equal(limited.paths.length,2);

    const unlimited = await ctx.registerFolder(tmpRoot,{includeSubfolders:true,maxFiles:0});
    assert.equal(unlimited.paths.length,3);

    ctx.options = {folderIncludeSubfolders:false,folderMaxFiles:2000};
    ctx.register = paths => paths.map(p => ({id:p,path:p}));
    const droppedDir = await ctx.registerDropped([tmpRoot]);
    assert.equal(droppedDir.fileEntries.length,0);
    assert.deepEqual(Array.from(droppedDir.folderEntries.map(x => x.path)),[
      path.join(tmpRoot,'a.mp3'),
      path.join(tmpRoot,'b.mp4')
    ]);
    const droppedMixed = await ctx.registerDropped([path.join(tmpRoot,'sub','c.flac'),tmpRoot],{includeSubfolders:true});
    assert.equal(droppedMixed.fileEntries.length,1);
    assert.equal(droppedMixed.folderEntries.length,3);
  } finally {
    await fsp.rm(tmpRoot,{recursive:true,force:true});
  }
});

test('multiple panic keys: backwards compatibility, deduplication, and matching',() => {
  const start = player.indexOf('let panicActive = false');
  const end = player.indexOf('function renderPanicOverlay(');
  const esc = {code:'Escape',label:'Esc',ctrlKey:false,altKey:false,shiftKey:false,metaKey:false};
  const combo = {code:'KeyH',label:'Ctrl + Shift + H',ctrlKey:true,altKey:false,shiftKey:true,metaKey:false};
  const context = {
    state:{panicKey:esc,panicKeys:[combo,esc]}
  };
  vm.runInNewContext(player.slice(start,end)+';this.customShortcutActions=customShortcutActions;',context);
  const list = context.panicKeyList();
  assert.equal(list.length,2,'deduplicates legacy panicKey and panicKeys');
  assert.equal(context.matchPanicShortcut({code:'Escape',ctrlKey:false,altKey:false,shiftKey:false,metaKey:false,repeat:false}),true);
  assert.equal(context.matchPanicShortcut({code:'KeyH',ctrlKey:true,altKey:false,shiftKey:true,metaKey:false,repeat:false}),true);
  assert.equal(context.matchPanicShortcut({code:'KeyH',ctrlKey:false,altKey:false,shiftKey:false,metaKey:false,repeat:false}),false);
});

test('global panic keys: modifier/function-key guard and Electron accelerator conversion',() => {
  const start = player.indexOf('let panicActive = false');
  const end = player.indexOf('function renderPanicOverlay(');
  const plain = {code:'KeyH',label:'H',ctrlKey:false,altKey:false,shiftKey:false,metaKey:false};
  const combo = {code:'KeyH',label:'Cmd + Shift + H',ctrlKey:false,altKey:false,shiftKey:true,metaKey:true};
  const fnKey = {code:'F12',label:'F12',ctrlKey:false,altKey:false,shiftKey:false,metaKey:false};
  const context = {state:{globalPanicKeys:[combo,fnKey,combo]}};
  vm.runInNewContext(player.slice(start,end)+';this.customShortcutActions=customShortcutActions;',context);
  assert.equal(context.globalPanicKeyList().length,2,'deduplicates globalPanicKeys');
  assert.equal(context.isGlobalPanicBindingAllowed(plain),false,'blocks unmodified character keys');
  assert.equal(context.isGlobalPanicBindingAllowed(combo),true,'allows modifier + key');
  assert.equal(context.isGlobalPanicBindingAllowed(fnKey),true,'allows function keys');

  const mainCjs = fs.readFileSync(require.resolve('../app/main.cjs'),'utf8');
  const mainStart = mainCjs.indexOf('const registeredGlobalPanic = new Set();');
  const mainEnd = mainCjs.indexOf('let options = {};');
  const registered = [];
  const mainCtx = {
    globalShortcut:{
      register:(acc,cb) => { registered.push({acc,cb}); return true; },
      unregister:() => {}
    },
    window:{isDestroyed:() => false,webContents:{send:() => {}}}
  };
  vm.runInNewContext(mainCjs.slice(mainStart,mainEnd),mainCtx);
  assert.equal(mainCtx.bindingToAccelerator(plain),'');
  assert.equal(mainCtx.bindingToAccelerator(combo),'Shift+Super+H');
  assert.equal(mainCtx.bindingToAccelerator(fnKey),'F12');
  const res = mainCtx.syncGlobalPanicShortcuts([plain,combo,fnKey]);
  assert.deepEqual(Array.from(res.registered),['Shift+Super+H','F12']);
  assert.deepEqual(Array.from(res.failed),[]);
  const panicListeners = player.match(/api\.onPanicToggle\?\./g) || [];
  assert.equal(panicListeners.length,1,'api.onPanicToggle must be registered exactly once');
});

test('custom shortcuts: repeat, shuffle, and speedToggle (1x <-> last non-1x speed)',() => {
  const start = player.indexOf('let panicActive = false');
  const end = player.indexOf('function renderPanicOverlay(');
  const keyL = {code:'KeyL',label:'L',ctrlKey:false,altKey:false,shiftKey:false,metaKey:false};
  const keyV = {code:'KeyV',label:'V',ctrlKey:false,altKey:false,shiftKey:false,metaKey:false};
  let currentSpeed = 1.75;
  const statuses = [];
  const context = {
    state:{
      lastNonOneSpeed:1.5,
      customShortcuts:{
        repeat:[keyL,keyL],
        speedToggle:[keyV]
      }
    },
    limit:(v,min,max) => Math.min(max,Math.max(min,v)),
    value:id => id === 'fineSpeed' ? String(currentSpeed) : '',
    setSpeed:s => { currentSpeed = s; if (Math.abs(s - 1) >= .005) context.state.lastNonOneSpeed = s; },
    rememberTrackSettings:() => {},
    save:() => {},
    status:msg => statuses.push(msg),
    tr:(ja) => ja
  };
  vm.runInNewContext(player.slice(start,end)+';this.customShortcutActions=customShortcutActions;',context);
  assert.equal(context.customShortcutList('repeat').length,1,'deduplicates custom shortcut bindings');
  assert.equal(context.matchCustomShortcut({code:'KeyL',ctrlKey:false,altKey:false,shiftKey:false,metaKey:false,repeat:false}),'repeat');
  assert.equal(context.matchCustomShortcut({code:'KeyV',ctrlKey:false,altKey:false,shiftKey:false,metaKey:false,repeat:false}),'speedToggle');
  assert.equal(context.matchCustomShortcut({code:'KeyX',ctrlKey:false,altKey:false,shiftKey:false,metaKey:false,repeat:false}),'');

  context.toggleSpeedOneAndLast();
  assert.equal(currentSpeed,1,'switches from 1.75x to 1x');
  assert.equal(context.state.lastNonOneSpeed,1.75,'remembers 1.75x');
  context.toggleSpeedOneAndLast();
  assert.equal(currentSpeed,1.75,'restores 1.75x from 1x');
  assert.ok(statuses.length === 2);

  for (const id of ['tuningCycle','tuning432','tuning528','tuningOriginal','outputProfileCycle','soundEnabled','effectReset','ambienceToggle','brainwaveToggle','smartSpeedToggle','normalizeToggle','visualizerToggle']) {
    assert.ok(context.customShortcutActions.some(a => a.id === id && a.group === 'sound'),`sound shortcut action ${id} exists`);
  }
  for (const id of ['speedDown','speedUp','stop','seekBack10','seekForward10','volumeDown','volumeUp','muteToggle']) {
    assert.ok(context.customShortcutActions.some(a => a.id === id && a.group === 'playback'),`playback shortcut action ${id} exists`);
  }
  for (const id of ['panelToggle','fullscreenToggle','pipToggle','screenshot','commandPalette','modeVideo','modeMusic','modeRelax','modeMeditation','modeWorkout']) {
    assert.ok(context.customShortcutActions.some(a => a.id === id && a.group === 'view'),`view shortcut action ${id} exists`);
  }
});

test('footerRepeat displays distinct off, one, and all states',() => {
  const html = fs.readFileSync(require.resolve('../app/index.html'),'utf8');
  assert.match(html,/id="footerRepeat"[^>]*data-repeat="off"/);
  assert.match(html,/id="footerRepeatOne"[^>]*hidden/);
  assert.match(player,/footerRepeat'\)\.dataset\.repeat\s*=\s*repeatMode/);
  assert.match(player,/footerRepeatOne'\)\.hidden\s*=\s*repeatMode !== 'one'/);
  assert.match(player,/\$\('footerRepeat'\)\.onclick[\s\S]*?new Event\('input'/);
});

test('footerShuffle syncs disabled state, aria-pressed, and triggers shuffleQueue',() => {
  const html = fs.readFileSync(require.resolve('../app/index.html'),'utf8');
  assert.match(html,/id="footerShuffle"[^>]*aria-pressed="false"/);
  assert.match(player,/\$\('footerShuffle'\)\)\s*\$\('footerShuffle'\)\.disabled\s*=\s*shuffleDisabled/);
  assert.match(player,/syncAttr\(\$\('footerShuffle'\),'aria-pressed',String\(shuffleOn\)\)/);
  assert.match(player,/\$\('footerShuffle'\)\)\s*\$\('footerShuffle'\)\.onclick\s*=\s*shuffleQueue/);
});

test('library tab context menu includes Add all to queue',() => {
  assert.match(player,/mediaViewMenuItems\(view\)[\s\S]*?'すべてキューに追加','Add all to queue'[\s\S]*?appendToQueue\(allIds\)/);
});

test('main.cjs permits speaker-selection and media on main frame for audio output devices',() => {
  const mainCjs = fs.readFileSync(require.resolve('../app/main.cjs'),'utf8');
  assert.match(mainCjs,/if \(isMainFrame\) return \[[^\]]*'speaker-selection'[^\]]*'media'[^\]]*\]\.includes\(permission\)/);
  assert.match(player,/addEventListener\?\.\('devicechange',\s*refreshAudioDevices\)/);
});

test('meditation breathing guide matches visual expansion, duration, and empty-lung hold across patterns',() => {
  const customIdx = player.indexOf('const customBreathingFields =');
  const customEnd = player.indexOf('const fields =');
  const medDefIdx = player.indexOf('const meditationDefaults =');
  const medDefEnd = player.indexOf('const builtInRelaxScenes =');
  const patIdx = player.indexOf('const breathingPatterns = new Map');
  const patEnd = player.indexOf('function stepBreathAnimation()');
  const matchIdx = player.indexOf('function matchingMeditationPreset()');
  const matchEnd = player.indexOf('function applyMeditationSettings(');

  const vals = {
    breathing:true,
    breathingPattern:'box',
    breathingInhale:4,
    breathingHoldIn:0,
    breathingExhale:6,
    breathingHoldOut:0,
    meditationMinutes:1,
    meditationGuideMinutes:1,
    meditationClosingMinutes:0,
    sessionSound:'silent',
    bell:true,
    meditationEndBell:true,
    meditationFade:0,
    meditationScene:''
  };
  const inputs = {
    breathingInhale:{min:'1',max:'10',defaultValue:'4',get valueAsNumber(){return Number(vals.breathingInhale);}},
    breathingHoldIn:{min:'0',max:'8',defaultValue:'0',get valueAsNumber(){return Number(vals.breathingHoldIn);}},
    breathingExhale:{min:'1',max:'10',defaultValue:'6',get valueAsNumber(){return Number(vals.breathingExhale);}},
    breathingHoldOut:{min:'0',max:'8',defaultValue:'0',get valueAsNumber(){return Number(vals.breathingHoldOut);}},
    customBreathing:{hidden:true},
    meditationPreset:{value:'breath1'}
  };
  const ctx = {
    $:id => inputs[id] || null,
    limit:(v,min,max) => Math.min(max,Math.max(min,Number(v))),
    value:id => vals[id],
    write:(id,v) => { vals[id] = v; }
  };
  const snippet = [
    player.slice(customIdx, customEnd),
    player.slice(medDefIdx, medDefEnd),
    player.slice(matchIdx, matchEnd),
    player.slice(patIdx, patEnd),
    'this.breathingState = breathingState;',
    'this.computeBreathingState = computeBreathingState;',
    'this.isSessionGuidedAt = isSessionGuidedAt;',
    'this.matchingMeditationPreset = matchingMeditationPreset;',
    'this.syncMeditationPhaseInputs = syncMeditationPhaseInputs;'
  ].join('\n');
  vm.runInNewContext(snippet, ctx);

  // 1. Box breathing (4-4-4-4): holdIn stays expanded (1), holdOut stays contracted (0)
  const boxStart = ctx.breathingState(0);
  assert.equal(boxStart.phase, 'inhale');
  assert.equal(boxStart.remainSec, 4);
  assert.ok(Math.abs(boxStart.expansion - 0) < 1e-6);

  const boxMidInhale = ctx.breathingState(2000);
  assert.equal(boxMidInhale.phase, 'inhale');
  assert.equal(boxMidInhale.remainSec, 2);
  assert.ok(Math.abs(boxMidInhale.expansion - 0.5) < 1e-6);

  const boxHoldIn = ctx.breathingState(5500);
  assert.equal(boxHoldIn.phase, 'holdIn');
  assert.equal(boxHoldIn.remainSec, 3);
  assert.equal(boxHoldIn.expansion, 1, 'post-inhale hold keeps circle fully expanded');

  const boxMidExhale = ctx.breathingState(10000);
  assert.equal(boxMidExhale.phase, 'exhale');
  assert.equal(boxMidExhale.remainSec, 2);
  assert.ok(Math.abs(boxMidExhale.expansion - 0.5) < 1e-6);

  const boxHoldOut = ctx.breathingState(13500);
  assert.equal(boxHoldOut.phase, 'holdOut');
  assert.equal(boxHoldOut.remainSec, 3);
  assert.equal(boxHoldOut.expansion, 0, 'post-exhale hold keeps circle fully contracted');

  // 2. 4-7-8 Relax breathing: 8-second exhale is exactly halfway at 15s (not prematurely finished at 3.8s)
  vals.breathingPattern = 'relax';
  const relaxHold = ctx.breathingState(4000);
  assert.equal(relaxHold.phase, 'holdIn');
  assert.equal(relaxHold.remainSec, 7);
  assert.equal(relaxHold.expansion, 1);

  const relaxHalfExhale = ctx.breathingState(15000); // 4s inhale + 7s hold + 4s into 8s exhale
  assert.equal(relaxHalfExhale.phase, 'exhale');
  assert.equal(relaxHalfExhale.remainSec, 4);
  assert.ok(Math.abs(relaxHalfExhale.expansion - 0.5) < 1e-6, '8s exhale reaches 50% exactly at 4s into exhale');

  // 3. Custom breathing skips 0-second holds cleanly
  vals.breathingPattern = 'custom';
  const customAt4s = ctx.breathingState(4000);
  assert.equal(customAt4s.cycleSeconds, 10);
  assert.equal(customAt4s.phase, 'exhale', '0-second holdIn is skipped');
  assert.equal(customAt4s.remainSec, 6);

  // 4. Opening guide -> Stillness -> Closing guide (still10: 1m guide, 8m still, 1m closing)
  const stillSess = {guide:60000, closing:60000};
  assert.equal(ctx.isSessionGuidedAt(stillSess, 30000, 570000), true, 'opening guide active');
  assert.equal(ctx.isSessionGuidedAt(stillSess, 120000, 480000), false, 'stillness unguided');
  assert.equal(ctx.isSessionGuidedAt(stillSess, 550000, 50000), true, 'closing guide active');

  // 5. Preset matching & phase input sync
  assert.equal(ctx.matchingMeditationPreset(), 'breath1');
  vals.meditationMinutes = 10;
  vals.meditationGuideMinutes = 1;
  vals.meditationClosingMinutes = 1;
  ctx.syncMeditationPhaseInputs();
  assert.equal(vals.meditationStillMinutes, 8);
  assert.equal(ctx.matchingMeditationPreset(), 'still10');
});

test('LAN browser meditation breathing guide matches holdIn/holdOut expansion and preset phases',() => {
  const browserJs = fs.readFileSync(require.resolve('../app/browser.js'),'utf8');
  const start = browserJs.indexOf('const brBreathingPatterns =');
  const end = browserJs.indexOf('function stepBrowserBreathAnim()');
  const dom = {
    brMedInhale:{value:'4'},
    brMedHoldIn:{value:'0'},
    brMedExhale:{value:'6'},
    brMedHoldOut:{value:'2'}
  };
  const ctx = {
    $:id => dom[id] || null,
    tr:(ja) => ja
  };
  vm.runInNewContext(
    browserJs.slice(start, end) +
    ';this.computeBrowserBreathingState=computeBrowserBreathingState;this.brMedPresetDefaults=brMedPresetDefaults;this.isBrowserMedGuided=isBrowserMedGuided;',
    ctx
  );
  assert.equal(ctx.computeBrowserBreathingState('box', 5000).phase, 'holdIn');
  assert.equal(ctx.computeBrowserBreathingState('box', 5000).expansion, 1);
  assert.equal(ctx.computeBrowserBreathingState('box', 13000).phase, 'holdOut');
  assert.equal(ctx.computeBrowserBreathingState('box', 13000).expansion, 0);
  assert.ok(Math.abs(ctx.computeBrowserBreathingState('relax', 15000).expansion - 0.5) < 1e-6);
  assert.equal(ctx.computeBrowserBreathingState('custom', 4000).phase, 'exhale');
  assert.equal(ctx.computeBrowserBreathingState('custom', 10500).phase, 'holdOut');
  assert.equal(ctx.brMedPresetDefaults.still10.guideMin, 1);
  assert.equal(ctx.brMedPresetDefaults.still10.closingMin, 1);
  assert.equal(ctx.brMedPresetDefaults.sleep15.fadeSec, 60);
});

test('workout mode persists settings, localizes all plans, labels rest/stretch phases, and fires 10s cue accurately',() => {
  const plansIdx = player.indexOf('const workoutPlans =');
  const medDefIdx = player.indexOf('const meditationDefaults =');
  const fnIdx = player.indexOf('function workoutPlanTitle(');
  const fnEnd = player.indexOf('function workoutMessage(');
  const pollIdx = player.indexOf('function pollWorkout()');
  const pollEnd = player.indexOf('function renderMode()');

  let lang = 'ja';
  const vals = {workoutVoiceEnabled:true, workoutVoiceLevel:'detailed'};
  const dom = {
    workoutPhase:{textContent:''},
    workoutExercise:{textContent:''},
    workoutInstruction:{textContent:''},
    workoutTime:{value:''},
    workoutProgress:{value:0}
  };
  const countdowns = [];
  let skipped = 0;
  const ctx = {
    ambienceModes:['rain'],
    mixerFields:['rainVolume','toneVolume'],
    $:id => dom[id],
    tr:(ja,en,params) => {
      let s = lang === 'ja' ? ja : en;
      if (params) for (const [k,v] of Object.entries(params)) s = s.replace(`{${k}}`, v);
      return s;
    },
    value:id => vals[id],
    clock:sec => `00:${String(Math.floor(sec)).padStart(2,'0')}`,
    workoutCountdownMessage:msg => countdowns.push(msg),
    skipWorkout:() => { skipped++; },
    workoutSession:null
  };
  vm.runInNewContext([
    player.slice(plansIdx, medDefIdx),
    player.slice(fnIdx, fnEnd),
    player.slice(pollIdx, pollEnd),
    'this.workoutPlans=workoutPlans;this.fields=fields;this.workoutPhaseLabel=workoutPhaseLabel;this.workoutStartPrompt=workoutStartPrompt;this.pollWorkout=pollWorkout;'
  ].join('\n'), ctx);

  // 1. All 3 workout settings are persisted in fields
  for (const id of ['workoutPreset','workoutVoiceLevel','workoutVoiceEnabled']) {
    assert.ok(ctx.fields.includes(id), `${id} must be persisted in fields`);
  }

  // 2. Clean Japanese punctuation & English translations for every entry
  for (const plan of Object.values(ctx.workoutPlans)) {
    assert.ok(plan.name && plan.nameEn);
    for (const entry of plan.entries) {
      assert.ok(!entry[2].endsWith('.'), `Japanese instruction must not end with ASCII period: ${entry[2]}`);
      assert.ok(entry[3] && entry[4], `English title & instruction exist for ${entry[0]}`);
    }
  }

  // 3. Rest & stretch phase labels vs normal exercises, plus minimal vs detailed prompt
  const quickEntries = ctx.workoutPlans.quick.entries;
  assert.equal(ctx.workoutPhaseLabel(quickEntries[0]), '運動中');
  assert.equal(ctx.workoutPhaseLabel(quickEntries[2]), '休憩');
  assert.equal(ctx.workoutPhaseLabel(quickEntries[4]), '整理・ストレッチ');
  assert.equal(ctx.workoutStartPrompt(quickEntries[0], 'minimal'), 'スクワットを開始します。');
  assert.match(ctx.workoutStartPrompt(quickEntries[0], 'detailed'), /スクワットを開始します。呼吸を止めず/);

  lang = 'en';
  assert.equal(ctx.workoutPhaseLabel(quickEntries[2]), 'Rest');
  assert.equal(ctx.workoutPhaseLabel(quickEntries[4]), 'Cool down');
  assert.equal(ctx.workoutStartPrompt(quickEntries[0], 'minimal'), 'Start Squat.');
  assert.match(ctx.workoutStartPrompt(quickEntries[0], 'detailed'), /^Start Squat\. Keep breathing/);

  // 4. 10-second countdown timing, deduplication, and voice toggle/level respect
  lang = 'ja';
  const now = Date.now();
  ctx.workoutSession = {plan:ctx.workoutPlans.core, index:0, pausedAt:0, announcing:false, end:now + 15000, tenSecAnnounced:false};
  ctx.pollWorkout();
  assert.equal(countdowns.length, 0, 'does not prematurely announce 10s left when 15s remain');

  ctx.workoutSession.end = now + 10200;
  ctx.pollWorkout();
  ctx.pollWorkout();
  assert.equal(countdowns.length, 1, 'announces 10s left exactly once');
  assert.equal(countdowns[0], 'あと10秒です。フォームを保ちます。');

  // Voice disabled -> silent
  countdowns.length = 0;
  vals.workoutVoiceEnabled = false;
  ctx.workoutSession = {plan:ctx.workoutPlans.core, index:0, pausedAt:0, announcing:false, end:now + 10000, tenSecAnnounced:false};
  ctx.pollWorkout();
  assert.equal(countdowns.length, 0, 'respects workoutVoiceEnabled=false');

  // Minimal voice level -> silent mid-exercise
  vals.workoutVoiceEnabled = true;
  vals.workoutVoiceLevel = 'minimal';
  ctx.workoutSession = {plan:ctx.workoutPlans.core, index:0, pausedAt:0, announcing:false, end:now + 10000, tenSecAnnounced:false};
  ctx.pollWorkout();
  assert.equal(countdowns.length, 0, 'minimal voice level skips mid-exercise 10s chatter');
});

test('relaxation mode resets ramping on sleep/off and handles Escape on dimOverlay before button guard',() => {
  assert.match(player,/function finishSleep\(\)[\s\S]*?rampingScheduler\.reset\(\)/);
  assert.match(player,/const turnMixerOff = includeMusic =>[\s\S]*?rampingScheduler\.reset\(\)/);
  const escDimIdx = player.indexOf("if (event.code === 'Escape' && !$('dimOverlay').hidden)");
  const btnGuardIdx = player.indexOf("if (/INPUT|BUTTON|SELECT|TEXTAREA/.test(event.target.tagName) && !(event.ctrlKey", escDimIdx);
  assert.ok(escDimIdx > 0 && btnGuardIdx > escDimIdx, 'Escape restores dimOverlay before BUTTON target guard returns');

  const browserJs = fs.readFileSync(require.resolve('../app/browser.js'),'utf8');
  assert.match(browserJs,/const turnBrowserMixerOff = includeMusic =>[\s\S]*?browserRamping\?\.reset\?\.\(\)/);
});
