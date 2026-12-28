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
