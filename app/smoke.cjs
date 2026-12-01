const assert = require('node:assert/strict');
const {setTimeout:delay} = require('node:timers/promises');
const fs = require('node:fs/promises');
const path = require('node:path');
const {BrowserWindow} = require('electron');
module.exports = async ({window,settings,smokeInfo}) => {
  const js = (code, gesture) => window.webContents.executeJavaScript(code,gesture);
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
  const signal = await js(`(async () => {
    const analyser = audio.context.createAnalyser();
    audio.fade.connect(analyser);
    await new Promise(resolve => setTimeout(resolve,300));
    const samples = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(samples);
    return samples.some(sample => Math.abs(sample) > .01);
  })()`);
  assert.equal(signal,true,'Audio samples reach the output graph');
  await capture(window,'desktop');
  await js('document.querySelector("[data-mode=music]").click()');
  assert.equal(await js('media.paused'),false);
  assert.equal(await js('state.queue.length'),2);
  await js('document.getElementById("next").click()',true);
  await wait('state.index === 1 && !media.paused && media.currentTime > .1');
  await js('document.getElementById("seek").value = 5; document.getElementById("seek").dispatchEvent(new Event("input"))');
  await wait('media.currentTime >= 5');
  const {url,shared} = settings();
  const browser = await fetch(url);
  assert.equal(browser.status,200);
  const ranged = await fetch(url + '/media/' + shared[0],{headers:{Range:'bytes=16-47'}});
  assert.equal(ranged.status,206);
  assert.equal((await ranged.arrayBuffer()).byteLength,32);
  const remote = await fetch(url + '/control?action=toggle',{method:'POST',headers:{Origin:url}});
  assert.equal(remote.status,200);
  await wait('media.paused');
  await js(`document.querySelector('[data-mode=music]').click();
    document.querySelector('#gaplessToggle').checked = true;
    select(0,{position:Math.max(0,media.duration-1.6),manual:false})`,true);
  await wait('Boolean(gapless?.active && gapless?.pending && gapless.active.end === gapless.pending.when)');
  await wait('state.index === 1 && Boolean(gapless?.active) && playbackTime() > .1');
  await js("pausePlayback(); document.querySelector('#gaplessToggle').checked = false");
  await js("document.querySelector('#settings').click()");
  await wait("document.getElementById('modal').open");
  assert.equal(await js("document.querySelectorAll('#dialogFields details').length"),4);
  await capture(window,'desktop-settings');
  await js("document.getElementById('modal').close('cancel')");
  await js("document.querySelector('[data-tab=lists]').click()");
  await wait('state.tab === "lists"');
  await delay(120);
  await capture(window,'desktop-playlists');
  const view = new BrowserWindow({width:390,height:840,show:false,webPreferences:{sandbox:true}});
  try {
    await view.loadURL(url);
    const evaluate = (code,gesture) => view.webContents.executeJavaScript(code,gesture);
    await wait('queue.length >= 1 && paired',evaluate);
    await evaluate('document.querySelector("#library button").click()',true);
    await wait('media.readyState >= 2 && !media.paused',evaluate);
    await evaluate('document.querySelector("#browserTuning").value = "-31.77"; document.querySelector("#browserTuning").dispatchEvent(new Event("input"))',true);
    await wait('Boolean(effects && effects.context.state === "running")',evaluate);
    await capture(view,'browser-390');
    assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'),true,'Mobile browser has no horizontal overflow');
    await evaluate('document.querySelector("#remote").click()',true);
    await wait('remoteMode && Boolean(hostState?.control)',evaluate);
    assert.equal(await evaluate('media.paused'),true,'Switching to host controls pauses this device');
  } finally { view.close(); }
  if (smokeInfo) {
    const makeView = partition => new BrowserWindow({width:440,height:780,show:false,webPreferences:{sandbox:true,partition}});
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
      console.log('LAN playback passed: two paired browsers, insecure-origin DSP, converted video & subtitles, range seek, host authorization and device revocation');
    } finally { first.close(); second.close(); }
  }
  console.log('Onigiri smoke passed: desktop DSP, mode switch, queue switch, seek, browser range, host pause, 390px browser playback and DSP');
};
