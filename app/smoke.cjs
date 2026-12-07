const assert = require('node:assert/strict');
const {once} = require('node:events');
const {setTimeout:delay} = require('node:timers/promises');
const fs = require('node:fs/promises');
const path = require('node:path');
const {app,BrowserWindow,Menu} = require('electron');
module.exports = async ({window,settings,smokeInfo,browserUrl,sleepBlocked}) => {
  const js = async (code, gesture) => {
    try { return await window.webContents.executeJavaScript(code,gesture); }
    catch (error) { throw Error('Renderer check failed: '+code.slice(0,180)+' · '+error.message); }
  };
  const output = process.env.ONIGIRI_SMOKE_CAPTURE;
  const capture = async (view,name) => {
    if (output) await fs.writeFile(path.join(output,name+'.png'),(await view.webContents.capturePage()).toPNG());
  };
  const wait = async (expression,evaluate=js) => {
    for (let attempt = 0; attempt < 80; attempt++) {
      if (await evaluate(expression)) return;
      await delay(125);
    }
    throw Error('Timed out: ' + expression + ' · ' + await js("document.getElementById('status').textContent"));
  };
  await wait('document.querySelector("video").readyState >= 2');
  await js('document.getElementById("play").click()',true);
  await wait('Boolean(audio && audio.context.state === "running" && !media.paused && media.currentTime > .15)');
  if (process.env.ONIGIRI_AUDIO_SMOKE_ONLY === '1') {
    await require('../scripts/smoke-audio.cjs')({js,wait});
    return;
  }
  assert.deepEqual(await js(`Array.from(new Set(Array.from($('top-bar').querySelectorAll('button,select,summary'),
    control => getComputedStyle(control).fontSize)))`),['12px'],'All header control labels use the same font size');
  const initialBounds = window.getBounds();
  window.setPosition(initialBounds.x+18,initialBounds.y+18);
  await js(`$('speed').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0}));`);
  assert.equal(await js(`(() => { const menu=$('selectPopover').getBoundingClientRect(), anchor=$('speed').getBoundingClientRect();
    return $('selectPopover').matches(':popover-open') && menu.left >= 0 && menu.right <= innerWidth &&
      (menu.top >= anchor.bottom || menu.bottom <= anchor.top); })()`),true,'Custom dropdown stays attached after moving the window');
  await js(`$('selectPopover').querySelector('[data-index="4"]').click()`);
  assert.equal(await js(`$('speed').value`),'1.25','Custom dropdown dispatches the select change');
  await js(`$('speed').value='1'; $('speed').dispatchEvent(new Event('input',{bubbles:true})); $('speed').dispatchEvent(new Event('change',{bubbles:true}));`);
  await js(`(() => {
    draft=[{item:{id:'yt-smoke',youtube:'abcdefghijk',name:'Search result',channel:'Example channel',duration:245,
      publishedAt:'2026-11-21T00:00:00Z',views:123456,category:'OP'},reason:'Smoke'}];
    renderDraft();
    const button=document.querySelector('#draftItems .draft-control'), before=button.getBoundingClientRect().toJSON();
    button.dispatchEvent(new PointerEvent('pointerover',{bubbles:true}));
    window.__draftControlProof={before,after:button.getBoundingClientRect().toJSON(),tooltip:$('appTooltip').textContent,
      metadata:document.querySelector('#draftItems .item-meta').textContent,hints:[...document.querySelectorAll('#draftItems .draft-control')].every(item=>item.dataset.tooltipJa)};
    draft=[]; renderDraft();
  })()`);
  const draftControlProof = await js('window.__draftControlProof');
  assert.equal(draftControlProof.before.width,draftControlProof.after.width,'Hover does not move result controls');
  assert.equal(draftControlProof.hints,true,'Every result icon has an explanation');
  assert.match(draftControlProof.metadata,/4:05.*Example channel.*2026.*12\.3/,'Search result shows duration and basic video data');
  window.setBounds(initialBounds);
  const backgrounds = new Set();
  for (const [theme,scheme] of [['sepia','light'],['midnight','dark'],['light','light'],['dark','dark']]) {
    await js("$('themeToggle').click()");
    const appearance = await js(`({theme:document.documentElement.dataset.theme, name:$('themeName').textContent,
      icon:$('themeToggle').querySelector('[data-theme-icon]:not([hidden])').dataset.themeIcon,
      scheme:getComputedStyle(document.body).colorScheme, background:getComputedStyle(document.body).backgroundColor})`);
    assert.equal(appearance.theme,theme);
    assert.equal(appearance.icon,theme);
    assert.equal(appearance.name,await js(`themeName('${theme}')`));
    assert.equal(appearance.scheme,scheme);
    backgrounds.add(appearance.background);
    if (output) {
      await js('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))');
      await delay(80);
    }
    await capture(window,'theme-'+theme);
  }
  assert.equal(backgrounds.size,4,'Every theme changes the desktop palette');
  assert.equal(await js('media.paused'),false,'Theme changes leave playback running');
  const signal = await js(`(async () => {
    const analyser = audio.context.createAnalyser();
    audio.fade.connect(analyser);
    await new Promise(resolve => setTimeout(resolve,300));
    const samples = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(samples);
    return samples.some(sample => Math.abs(sample) > .01);
  })()`);
  assert.equal(signal,true,'Audio samples reach the output graph');
  const audioProof = await js(`(async () => {
    const rate = 48000, frequencies = [60,1000,8000];
    async function render(profile) {
      const context = new OfflineAudioContext(2,rate,rate);
      const rack = createSoundProcessor(context), source = context.createBufferSource();
      source.buffer = context.createBuffer(2,rate,rate);
      for (let channel=0;channel<2;channel++) {
        const samples = source.buffer.getChannelData(channel);
        for (let i=0;i<samples.length;i++) {
          samples[i] = frequencies.reduce((level,hz,index) => level+
            (channel === 0 || index !== 1 ? .08 : -.08)*Math.sin(2*Math.PI*hz*i/rate),0);
        }
      }
      source.connect(rack.input);
      rack.output.connect(context.destination);
      rack.set(OnigiriSound.settings(profile));
      source.start();
      const output = await context.startRendering(), left = output.getChannelData(0), right = output.getChannelData(1);
      const levels = frequencies.map(hz => {
        let sine=0,cosine=0;
        for (let i=rate/2;i<rate;i++) {
          sine += left[i]*Math.sin(2*Math.PI*hz*i/rate);
          cosine += left[i]*Math.cos(2*Math.PI*hz*i/rate);
        }
        return 4*Math.hypot(sine,cosine)/rate;
      });
      return {levels,difference:Math.max(...left.slice(rate/2).map((sample,index) => Math.abs(sample-right[index+rate/2])))};
    }
    const flat = await render({}), cut = await render({lowCut:200,highCut:4000}), mono = await render({width:0});
    const custom = await render({mode:'custom',customBands:[0,10,0,0,0,0,0,0,0,0]});
    const bypass = await render({mode:'pop',enabled:false,lowCut:200,highCut:4000,compressor:100,width:0,reverb:50});
    return {flat,cut,mono,custom,bypass};
  })()`);
  assert.ok(audioProof.cut.levels[0] < audioProof.flat.levels[0]*.18,'The low-cut attenuates 60 Hz');
  assert.ok(audioProof.cut.levels[2] < audioProof.flat.levels[2]*.4,'The high-cut attenuates 8 kHz');
  assert.ok(audioProof.cut.levels[1] > audioProof.flat.levels[1]*.85,'Passband retains 1 kHz');
  assert.ok(audioProof.custom.levels[0] > audioProof.custom.levels[1]*2,'Custom EQ boosts the chosen band relative to the midrange');
  assert.ok(audioProof.mono.difference < .001,'Zero stereo width yields identical left and right channels');
  for (let i=0;i<3;i++) assert.ok(Math.abs(audioProof.flat.levels[i]-audioProof.bypass.levels[i]) < .002);
  const effectProof = await js(`(async () => {
    const rate = 48000;
    async function render(profile, impulse) {
      const context = new OfflineAudioContext(2,rate,rate);
      const rack = createSoundProcessor(context), source = context.createBufferSource();
      source.buffer = context.createBuffer(2,rate,rate);
      for (let channel=0;channel<2;channel++) {
        const samples = source.buffer.getChannelData(channel);
        if (impulse) samples[rate/5] = .75;
        else for (let i=0;i<rate;i++) samples[i] = (i < rate/2 ? .06 : .84)*Math.sin(2*Math.PI*400*i/rate);
      }
      source.connect(rack.input);
      rack.output.connect(context.destination);
      rack.set(OnigiriSound.settings(profile));
      source.start();
      const output = (await context.startRendering()).getChannelData(0);
      const rms = (start,end) => Math.sqrt(output.slice(rate*start,rate*end).reduce((sum,value) => sum+value**2,0)/((end-start)*rate));
      const max = output.reduce((peak,value) => Math.max(peak,Math.abs(value)),0);
      return {quiet:rms(.3,.43),loud:rms(.75,.95),tail:rms(.27,.5),max};
    }
    const uncompressed = await render({},false), compressed = await render({compressor:80},false);
    const dry = await render({},true), wet = await render({reverb:40},true);
    return {uncompressed,compressed,dry,wet};
  })()`);
  assert.ok(effectProof.compressed.loud/effectProof.compressed.quiet <
    effectProof.uncompressed.loud/effectProof.uncompressed.quiet*.85,'Compression narrows the dynamic range');
  assert.ok(effectProof.dry.tail < 1e-7,'Flat mode produces no audible reverb tail');
  assert.ok(effectProof.wet.tail > .0001 && effectProof.wet.max < 1,'Reverb adds a measured tail without clipping the test impulse');
  console.log('Audio graph passed: graphic EQ, bypass, high/low cut, stereo width, compression and reverb');
  await capture(window,'desktop');
  await js('document.querySelector("[data-purpose=music] span:last-child").click()');
  assert.equal(await js('state.purpose === "music" && $("stage").hidden && !$("music").hidden'),true);
  assert.equal(await js('media.paused'),false);
  assert.equal(await js('state.queue.length'),2);
  await js('document.getElementById("next").click()',true);
  await wait('state.index === 1 && !media.paused && media.currentTime > .1');
  await js('document.getElementById("seek").value = 5; document.getElementById("seek").dispatchEvent(new Event("input"))');
  await wait('media.currentTime >= 5');
  const {url,shared} = settings();
  const browser = await fetch(url);
  assert.equal(browser.status,200);
  assert.equal((await fetch(url+'/library')).status,401);
  const token = new URLSearchParams(new URL(browserUrl()).hash.slice(1)).get('connect');
  const connected = await fetch(url+'/connect',{method:'POST',headers:{Origin:url,'Content-Type':'application/json'},body:JSON.stringify({token})});
  assert.equal(connected.status,200);
  const cookie = connected.headers.get('set-cookie').split(';')[0];
  const ranged = await fetch(url + '/media/' + shared[0],{headers:{Cookie:cookie,Range:'bytes=16-47'}});
  assert.equal(ranged.status,206);
  assert.equal((await ranged.arrayBuffer()).byteLength,32);
  const remote = await fetch(url + '/control?action=toggle',{method:'POST',headers:{Cookie:cookie,Origin:url}});
  assert.equal(remote.status,200);
  await wait('media.paused');
  await js(`document.querySelector('[data-purpose=music]').click();
    document.querySelector('#gaplessToggle').checked = true;
    select(0,{position:Math.max(0,media.duration-1.6),manual:false})`,true);
  await wait('Boolean(gapless?.active && gapless?.pending && gapless.active.end === gapless.pending.when)');
  await wait('state.index === 1 && Boolean(gapless?.active) && playbackTime() > .1');
  await js("pausePlayback(); document.querySelector('#gaplessToggle').checked = false");
  await js(`storeSubtitle(current.id,'Smoke LRC',[{startTime:0,endTime:4,text:'First line'},{startTime:4,endTime:12,text:'Second line'}],true); seek(5)`);
  await wait('$("musicLyrics").querySelector(".lyric-active")?.textContent === "Second line"');
  await capture(window,'desktop-music');
  await js(`document.querySelector('[data-purpose=relax]').click();
    const slider = (id,value) => { $(id).value=value; $(id).dispatchEvent(new Event('input')); };
    slider('mixMusic',.35); slider('rainVolume',.24); slider('fireVolume',.34); slider('windVolume',.16); slider('toneVolume',.1);`,true);
  assert.equal(await js("value('volume') === '0.35' && $('fireVolumeLevel').value === '34%'"),true);
  assert.deepEqual(await js("Array.from($('toneFrequency').options,option => Number(option.value))"),
    [174,285,396,417,432,528,639,741,777,852,888,963]);
  await js("$('toneFrequency').value='741'; $('toneFrequency').dispatchEvent(new Event('input'))");
  await wait("Math.abs(audio.oscillator.node.frequency.value-741) < 1 && $('toneName').textContent === '741 Hz'");
  const ambienceProof = await js(`(async () => {
    const analyser = audio.context.createAnalyser();
    audio.mix.connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    const strengths = [];
    slider('toneVolume',0);
    for (const mode of ['rain','fire','wind']) {
      audio.setAmbienceMix({[mode]:.85});
      await new Promise(resolve => setTimeout(resolve,600));
      analyser.getFloatTimeDomainData(samples);
      strengths.push(Math.sqrt(samples.reduce((sum,value)=>sum+value**2,0)/samples.length));
    }
    audio.mix.disconnect(analyser);
    updateAmbience();
    slider('toneVolume',.1);
    return strengths;
  })()`);
  assert.ok(ambienceProof.every(rms => rms > .001),'All three ambience channels produce audio');
  await capture(window,'desktop-relax');
  await js(`for (const id of mixerFields) slider(id,0); document.querySelector('[data-purpose=meditation]').click(); $('sessionStart').click();`,true);
  await wait('session && $("breathCircle").dataset.phase');
  await capture(window,'desktop-meditation');
  await js("$('sessionStart').click(); $('sleepStart').click();");
  await wait('Boolean(timer && !session)');
  assert.equal(sleepBlocked(),true);
  await js("timer.waiting = true; jump(1,true)");
  await wait('!timer');
  assert.equal(sleepBlocked(),false);
  await js("$('drawerToggle').click();");
  assert.equal(await js("$('sidebar').hidden && $('drawerToggle').getAttribute('aria-expanded') === 'false'"),true);
  await js("$('drawerToggle').click(); document.querySelector('[data-mode=simple]').click()");
  assert.equal(await js("document.body.classList.contains('simple') && $('sidebar').hidden && !$('simpleExit').hidden"),true);
  await js("$('exitSimple').click(); document.querySelector('[data-purpose=video]').click(); $('cc').click()");
  assert.equal(await js("$('trackTools').matches(':popover-open')"),true);
  await js("$('trackTools').hidePopover()",true);
  if (process.env.ONIGIRI_SMOKE_SKIP_FULLSCREEN !== '1') {
    await js("$('stageFullscreen').click()",true);
    await wait('fullScreen && document.body.classList.contains("theater-mode")');
    assert.equal(window.isFullScreen(),true);
    await js("$('stageFullscreen').click()",true);
    await wait('!fullScreen');
  }
  console.log('Desktop modes passed: music and lyrics, relaxation mixer, meditation, sleep timer'+
    (process.env.ONIGIRI_SMOKE_SKIP_FULLSCREEN === '1' ? '' : ' and fullscreen'));
  await js("document.querySelector('#settings').click()");
  await wait("document.getElementById('modal').open");
  assert.equal(await js("document.querySelectorAll('#dialogFields details').length"),5);
  assert.equal(await js("document.querySelectorAll('#dialogFields details')[1].querySelector('select').options.length"),7);
  assert.equal(await js("document.querySelector('#dialogFields select').options.length"),8);
  assert.deepEqual(await js("Array.from(document.querySelectorAll('#dialogFields > label')[1].querySelector('select').options,option=>option.value)"),
    ['light','dark','sepia','midnight']);
  await capture(window,'desktop-settings');
  await js("const [locale, appearance] = document.querySelectorAll('#dialogFields > label > select'); locale.value = 'fr'; appearance.value = 'midnight'; $('modal').close('ok')");
  await wait("document.documentElement.lang === 'fr'");
  assert.equal(await js("document.getElementById('settings').getAttribute('aria-label')"),'Paramètres');
  assert.deepEqual(await js("[document.documentElement.dataset.theme,$('themeName').textContent]"),['midnight','Minuit']);
  assert.ok(Menu.getApplicationMenu().items.some(item => item.label === 'Fichier'));
  await js("document.querySelector('[data-tab=ai]').click()");
  await wait("!$('ai').hidden");
  await js('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
  await capture(window,'desktop-ai-guide');
  await js("$('aiConnection').click()");
  assert.equal(await js("document.querySelectorAll('.ai-guide p').length"),3);
  await wait("$('modal').open && [...document.querySelectorAll('#dialogFields details')].some(item => item.open && item.querySelector('select')?.options.length === 7)");
  assert.equal(await js("[...document.querySelectorAll('#dialogFields details')].some(item => [...item.querySelectorAll('button')].some(button => button.textContent === 'Connecter et utiliser'))"),true);
  await wait("!document.querySelector('.ai-model-picker button').disabled && document.querySelector('.ai-model-picker select').options.length >= 2");
  await js("(() => { const select = [...document.querySelectorAll('#dialogFields details select')].find(item => item.options.length === 7); select.value = 'claude'; select.dispatchEvent(new Event('change')); })()");
  await wait("document.querySelector('.ai-model-picker select').options.length >= 5");
  await js("(() => { const select = [...document.querySelectorAll('#dialogFields details select')].find(item => item.options.length === 7); select.value = 'ollama'; select.dispatchEvent(new Event('change')); })()");
  if (process.env.ONIGIRI_SMOKE_CODEX_MODELS === '1') {
    await js("(() => { const select = [...document.querySelectorAll('#dialogFields details select')].find(item => item.options.length === 7); select.value = 'codex'; select.dispatchEvent(new Event('change')); })()");
    await wait("document.querySelector('.ai-model-picker select').options.length > 2");
    await js("(() => { const select = [...document.querySelectorAll('#dialogFields details select')].find(item => item.options.length === 7); select.value = 'antigravity'; select.dispatchEvent(new Event('change')); })()");
    await wait("document.querySelector('.ai-model-picker select').options.length > 2");
    await js("(() => { const select = [...document.querySelectorAll('#dialogFields details select')].find(item => item.options.length === 7); select.value = 'ollama'; select.dispatchEvent(new Event('change')); })()");
  }
  assert.equal(await js("document.querySelector('.ai-model-picker select').querySelector('option[value=__custom__]') !== null"),true);
  await js("(() => { const selection = document.querySelector('.ai-model-picker select'); selection.value='__custom__'; selection.dispatchEvent(new Event('change')); })()");
  await wait("!document.querySelector('.ai-model-picker button').disabled");
  assert.equal(await js("document.querySelector('.ai-model-picker select').value"),'__custom__');
  assert.equal(await js("!document.querySelector('.ai-model-picker').nextElementSibling.nextElementSibling.hidden"),true);
  await js("(() => { const selection = document.querySelector('.ai-model-picker select'); selection.value=''; selection.dispatchEvent(new Event('change')); })()");
  await js('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
  await delay(80);
  await capture(window,'desktop-ai-connection');
  const listedModel = await js("document.querySelector('.ai-model-picker select option:nth-child(2)')?.value || ''");
  if (listedModel && listedModel !== '__custom__') {
    await js("(() => { const selection = document.querySelector('.ai-model-picker select'); selection.value = selection.options[1].value; selection.dispatchEvent(new Event('change')); $('modal').close('ok'); })()");
    await wait('state.integrations?.ai?.provider === "ollama" && Boolean(state.integrations.ai.profiles.ollama.model)');
    assert.equal(await js('state.integrations.ai.profiles.ollama.model'),listedModel);
  } else await js("$('modal').close('cancel')");
  await js("document.querySelector('[data-mode=advanced]').click()");
  await js("document.querySelector('[data-tab=audio]').click()");
  await js("const eq = document.querySelector('#desktopSound select'); eq.value='jazz'; eq.dispatchEvent(new Event('input'))");
  await wait("state.sound.mode === 'jazz'");
  await js("const eqBand = document.querySelector('#desktopSound input[type=range]'); eqBand.value='7'; eqBand.dispatchEvent(new Event('input'));");
  assert.equal(await js("state.sound.mode === 'custom' && state.sound.customBands[0] === 7"),true);
  await js("document.querySelector('#desktopSound').scrollIntoView({block:'center'});");
  await delay(120);
  await capture(window,'desktop-eq');
  await js("document.querySelector('[data-tab=queue]').click(); $('queueView').value='lists'; $('queueView').dispatchEvent(new Event('change'));");
  await wait('state.queueView === "lists" && !$("lists").hidden');
  await delay(120);
  await capture(window,'desktop-playlists');
  const size = window.getContentSize();
  window.setContentSize(620,590);
  await wait('innerWidth < 700');
  await js("$('quickLanguage').value='ja'; $('quickLanguage').dispatchEvent(new Event('change')); if (!$('sidebar').hidden) $('drawerToggle').click();");
  assert.equal(await js('document.documentElement.scrollWidth <= innerWidth && $("fullscreen").getBoundingClientRect().right <= innerWidth'),true);
  assert.equal(await js("$('themeName').textContent === 'ミッドナイト' && $('drawerToggle').getBoundingClientRect().right <= innerWidth"),true);
  await capture(window,'desktop-compact');
  window.setContentSize(...size);
  const view = new BrowserWindow({width:390,height:840,show:false,webPreferences:{sandbox:true}});
  try {
    await view.loadURL(browserUrl());
    const evaluate = (code,gesture) => view.webContents.executeJavaScript(code,gesture);
    await wait('queue.length >= 1 && paired',evaluate);
    assert.equal(await evaluate('location.hash'),'', 'The launch ticket is removed from the browser URL');
    await evaluate('media.volume = .4');
    await evaluate('document.querySelector("#library button").click()',true);
    await wait('media.readyState >= 2 && !media.paused',evaluate);
    await evaluate('document.querySelector("#browserTuning").value = "-31.77"; document.querySelector("#browserTuning").dispatchEvent(new Event("input"))',true);
    await wait('Boolean(effects && effects.context.state === "running")',evaluate);
    assert.equal(await evaluate("media.volume"),.4,'Enabling browser effects preserves the native volume');
    assert.equal(await evaluate("document.getElementById('language').options.length"),8);
    await evaluate("document.getElementById('language').value='de'; document.getElementById('language').dispatchEvent(new Event('change'));");
    assert.equal(await evaluate("document.getElementById('remote').textContent"),'Host steuern');
    assert.equal(await evaluate('media.paused'),false,'Language change leaves playback running');
    await evaluate("document.getElementById('soundPanel').open=true; const eqMode = document.querySelector('#browserSound select'); eqMode.value='classic'; eqMode.dispatchEvent(new Event('input'));");
    assert.equal(await evaluate("JSON.parse(localStorage.getItem('onigiri.browser.player')).sound.mode"),'classic');
    await capture(view,'browser-390');
    await evaluate("document.getElementById('browserSound').scrollIntoView({block:'center'});");
    await delay(120);
    await capture(view,'browser-eq');
    assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'),true,'Mobile browser has no horizontal overflow');
    await evaluate('document.querySelector("#remote").click()',true);
    await wait('remoteMode && Boolean(hostState?.control)',evaluate);
    assert.equal(await evaluate('media.paused'),true,'Switching to host controls pauses this device');
  } finally { view.close(); }
  if (smokeInfo) {
    const makeView = partition => {
      const view = new BrowserWindow({width:440,height:780,show:false,webPreferences:{sandbox:true,partition}});
      // Trust only this smoke run's LAN certificate; production keeps normal TLS validation.
      view.webContents.session.setCertificateVerifyProc(({hostname,certificate},callback) => {
        let matches = false;
        try { matches = hostname === new URL(smokeInfo.url).hostname && new (require('node:crypto').X509Certificate)(certificate.data).fingerprint256 === smokeInfo.fingerprint; } catch {}
        callback(matches ? 0 : -3);
      });
      return view;
    };
    const first = makeView('smoke-lan-device-1'), second = makeView('smoke-lan-device-2');
    const run = view => (code,gesture) => view.webContents.executeJavaScript(code,gesture);
    const devices = [run(first),run(second)];
    try {
      await Promise.all([first.loadURL(smokeInfo.url),second.loadURL(smokeInfo.url)]);
      for (const browser of devices) {
        await wait("!document.querySelector('#pair').hidden",browser);
        await browser(`document.querySelector('#code').value = ${JSON.stringify(smokeInfo.code)}; document.querySelector('#pair form').requestSubmit()`);
        await wait('queue.length === 2 && paired',browser);
      }
      assert.equal(smokeInfo.devices().length,2);
      await devices[0]('select(0)',true);
      await wait('media.readyState >= 2 && !media.paused',devices[0]);
      await devices[0]('document.querySelector("#browserAmbience").value = "rain"; document.querySelector("#browserAmbience").dispatchEvent(new Event("input"))',true);
      await wait('Boolean(effects && effects.context.state === "running")',devices[0]);
      await devices[1](`select(queue.findIndex(item => item.id === ${JSON.stringify(smokeInfo.video)}),{converted:true})`,true);
      await wait('media.readyState >= 2 && !media.paused && media.videoWidth > 0 && media.textTracks.length === 1',devices[1]);
      assert.equal(await devices[0]('media.videoWidth'),0);
      await devices[1]('media.currentTime = 4');
      await wait('media.currentTime >= 4 && !media.seeking',devices[1]);
      await devices[0]('changeMode(true)');
      await wait('remoteMode && hostState && !hostState.control',devices[0]);
      const deviceId = smokeInfo.devices()[0].id;
      smokeInfo.permission(deviceId,true);
      await wait('hostState?.control',devices[0]);
      await devices[0]('control("toggle")');
      await wait('!media.paused');
      assert.equal(await devices[1]('media.paused'),false);
      smokeInfo.permission(deviceId,null);
      await wait('!paired && !document.querySelector("#pair").hidden',devices[0]);
      assert.equal(await devices[1]('paired && !media.paused'),true);
      await capture(second,'lan-converted-video');
      console.log('LAN playback passed: two paired HTTPS browsers, DSP, converted video & subtitles, range seek, host authorization and device revocation');
    } finally { first.close(); second.close(); }
    await js(`document.querySelector('[data-purpose=video]').click(); if ($('sidebar').hidden) $('drawerToggle').click(); $('queueView').value='queue'; $('queueView').dispatchEvent(new Event('change')); enqueue([items.get(${JSON.stringify(smokeInfo.video)})],true);`,true);
    await wait('media.readyState >= 2 && media.videoWidth > 0');
    await capture(window,'desktop-video');
  }
  await js("$('themeToggle').click()");
  await wait('Theme choice saved to disk',async () => {
    const file = path.join(app.getPath('userData'),'library.json');
    return JSON.parse(await fs.readFile(file,'utf8')).options.theme === 'light';
  });
  const reloaded = once(window.webContents,'did-finish-load');
  window.webContents.reload();
  await reloaded;
  await wait("document.documentElement.dataset.theme === 'light' && $('themeName').textContent === 'ライト'");
  if (process.env.ONIGIRI_SMOKE_DROP_FILE) {
    const file = process.env.ONIGIRI_SMOKE_DROP_FILE;
    await js(`(() => { const input = document.createElement('input'); input.type = 'file'; input.id = 'smokeDropInput'; document.body.append(input); })()`);
    const debuggerApi = window.webContents.debugger;
    debuggerApi.attach('1.3');
    try {
      const {root} = await debuggerApi.sendCommand('DOM.getDocument');
      const {nodeId} = await debuggerApi.sendCommand('DOM.querySelector',{nodeId:root.nodeId,selector:'#smokeDropInput'});
      await debuggerApi.sendCommand('DOM.setFileInputFiles',{nodeId,files:[file]});
      const before = await js('state.queue.length');
      await js(`(() => {
        const transfer = new DataTransfer();
        transfer.items.add(document.getElementById('smokeDropInput').files[0]);
        document.getElementById('stage').dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:transfer}));
      })()`);
      await wait(`state.queue.length === ${before+1}`);
      assert.equal(await js(`items.get(state.queue.at(-1))?.name`),path.basename(file));
      console.log('Desktop MP4 drop passed: native file path reaches the media queue');
    } finally { debuggerApi.detach(); }
  }
  console.log('Desktop themes passed: Editor cycle, 12 px labels, settings and locale sync, narrow layout and saved theme after reload');
  console.log('Onigiri smoke passed: desktop modes, mixer, lyrics, timer, queue, seek, secure browser connection and 390px browser DSP'+
    (process.env.ONIGIRI_SMOKE_SKIP_FULLSCREEN === '1' ? '' : ', fullscreen'));
};
