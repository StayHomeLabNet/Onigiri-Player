const assert = require('node:assert/strict');
const {BrowserWindow} = require('electron');
const {X509Certificate} = require('node:crypto');
const {setTimeout:delay} = require('node:timers/promises');
module.exports = async ({server,window,address}) => {
  const view = new BrowserWindow({show:false,width:390,height:844,webPreferences:{sandbox:true,backgroundThrottling:false,partition:'smoke-https-speed'}});
  view.webContents.session.setCertificateVerifyProc(({hostname,certificate},callback) => {
    let valid = false;
    try { valid = hostname === new URL(server.url).hostname && new X509Certificate(certificate.data).fingerprint256 === server.fingerprint; } catch {}
    callback(valid ? 0 : -3);
  });
  const js = code => view.webContents.executeJavaScript(code,true);
  const wait = async expression => {
    for (let attempt=0;attempt<100;attempt++) { if (await js(expression)) return; await delay(100); }
    throw Error('HTTPS browser smoke timed out: '+expression+' · '+JSON.stringify({devices:server.devices(),browser:await js("({paired,polling,accessRevision,index,rate:media.playbackRate,defaultRate:media.defaultPlaybackRate,ready:media.readyState,time:media.currentTime,queue:queue.map(item=>item.id),message:$('message').textContent})")}));
  };
  try {
    await view.loadURL(server.url);
    await wait("!document.querySelector('#pair').hidden");
    await js(`$('code').value=${JSON.stringify(server.code)}; $('pairForm').requestSubmit(); undefined`);
    await wait('paired && queue.length === 2');
    await js('select(0); undefined');
    await wait('media.readyState >= 2 && !media.paused');
    assert.equal(await js('media.controls'),false,'Use app controls instead of the browser’s fixed speed menu');
    await js("$('browserVideoMenu').click(); $('browserVideoSpeed').value='3'; $('browserVideoSpeed').dispatchEvent(new Event('change')); undefined");
    await wait("media.playbackRate === 3 && Number($('speed').value) === 3");
    assert.equal(await js("$('browserVideoMenu').getAttribute('aria-expanded')"),'true');
    assert.equal(await js('document.documentElement.scrollWidth <= innerWidth'),true,'Overlay fits a phone viewport');
    await js("Object.defineProperty(document,'fullscreenEnabled',{configurable:true,value:false}); $('browserVideoFullscreen').click(); undefined");
    await wait("$('browserStage').classList.contains('browser-video-expanded')");
    assert.equal(await js('media.playbackRate'),3,'In-page fullscreen keeps 3x playback');
    await js("$('browserVideoFullscreen').click(); undefined");
    await wait("!$('browserStage').classList.contains('browser-video-expanded')");
    // Hidden automation windows may suspend visual fade frames.
    await js('advance(1,false); undefined');
    await wait('index === 1 && media.readyState >= 2 && media.playbackRate === 3');
    await js('advance(-1,false); undefined');
    await wait('index === 0 && media.readyState >= 2 && media.playbackRate === 3');
    await js("$('browserVideoMenu').click(); $('browserVideoPlay').click(); undefined");
    await wait('media.paused');
    await js("$('browserVideoPlay').click(); undefined");
    await wait('!media.paused');
    await js("$('browserVideoSeek').value='12'; $('browserVideoSeek').dispatchEvent(new Event('input')); undefined");
    await wait('media.currentTime >= 12');
    await js("$('browserVideoMute').click(); undefined");
    assert.equal(await js('media.muted'),true);
    await js("$('browserVideoMute').click(); undefined");
    await js("(() => { const track=media.addTextTrack('subtitles','Overlay test','en'); track.addCue(new VTTCue(0,100,'Overlay caption')); const chapter=media.addTextTrack('chapters','Chapters','en'); chapter.addCue(new VTTCue(0,100,'First chapter')); })()");
    await wait("$('browserVideoSubtitles').options.length > 1 && $('browserVideoChapters').options.length > 1");
    await js("$('browserVideoSubtitles').value='0'; $('browserVideoSubtitles').dispatchEvent(new Event('change')); $('browserVideoChapters').value='0'; $('browserVideoChapters').dispatchEvent(new Event('change')); undefined");
    assert.equal(await js("[...media.textTracks].find(track=>track.kind==='subtitles').mode"),'showing');
    console.log('Video overlay controls passed: 3x menu, next/previous speed retention, play/pause, seek, and mute');
    // Use the native media property, exactly as a browser's own speed menu does.
    await js('media.playbackRate=2.5');
    await wait("Number($('speed').value) === 2.5 && media.defaultPlaybackRate === 2.5");
    await js('advance(1,false); undefined');
    await wait('index === 1 && media.readyState >= 2 && !media.paused && media.playbackRate === 2.5');
    assert.equal(await js("Number(JSON.parse(localStorage.getItem('onigiri.browser.player')).speed)"),2.5);
    // Give queued ratechange events time to settle; they must not cause a loop.
    await delay(200);
    assert.equal(await js('media.playbackRate'),2.5);
    await js('media.playbackRate=.5');
    await wait("Number($('speed').value) === .5 && media.defaultPlaybackRate === .5");
    await js('advance(-1,false); undefined');
    await wait('index === 0 && media.readyState >= 2 && media.playbackRate === .5');
    if (window) {
      const host = code => window.webContents.executeJavaScript(code,true);
      const hostWait = async expression => {
        for (let i=0;i<100;i++) { if (await host(expression)) return; await delay(100); }
        throw Error('LAN management UI timed out: '+expression+' · '+JSON.stringify(server.devices()));
      };
      const ids = await js('queue.map(item=>item.id)');
      await host(`(async () => { await syncLibraryFiles(); config.shared=${JSON.stringify(ids)}; await api.share(config.shared,[]); state.language='en'; activeLan={...await api.lanInfo(),address:${JSON.stringify(address)},protocol:'https',fingerprint:${JSON.stringify(server.fingerprint)}}; sharing(); })()`);
      await hostWait("$('modal').open && document.querySelectorAll('.lan-device-card').length === 1");
      assert.match(await host("document.querySelector('.lan-device-card').textContent"),/Connection expires/);
      const originalCode = server.info().code;
      await host("[...$('dialogFields').querySelectorAll('button')].find(button=>button.textContent==='Reissue code').click()");
      await hostWait(`document.querySelector('.lan-code').textContent !== ${JSON.stringify(originalCode)}`);
      assert.equal(await js('paired'),true,'Code rotation leaves the paired browser connected');
      await host("(() => { const card=document.querySelector('.lan-device-card'); card.querySelector('select').value='15'; [...card.querySelectorAll('button')].find(button=>button.textContent==='Reset expiry').click(); })()");
      await hostWait("(async () => (await api.devices())[0].expiresAt < Date.now()+16*60000)()");
      assert.ok(server.devices()[0].expiresAt < Date.now()+16*60000);
      await host("(() => { const details=document.querySelector('.lan-device-card details'); details.open=true; const scope=details.querySelector('select'); scope.value='custom'; scope.dispatchEvent(new Event('change')); details.querySelectorAll('input[type=checkbox]').forEach((input,index)=>input.checked=index===0); [...details.querySelectorAll('button')].find(button=>button.textContent==='Apply share scope').click(); })()");
      await hostWait("(async () => (await api.devices())[0].sharedIds?.length === 1)()");
      await wait('queue.length === 1');
      await host("(() => { const details=document.querySelector('.lan-device-card details'); details.querySelectorAll('input').forEach(input=>input.checked=false); [...details.querySelectorAll('button')].find(button=>button.textContent==='Apply share scope').click(); })()");
      await wait("queue.length === 0 && !media.getAttribute('src')");
      await host("$('modal').close(); undefined");
      console.log('LAN management UI passed: code rotation, per-device expiry, share scope changes and automatic browser refresh');
    }
    console.log('HTTPS browser smoke passed: certificate pinning, pairing, native rate synchronization, next/previous video speed retention');
  } finally { view.destroy(); }
};
