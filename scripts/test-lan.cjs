const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { networkInterfaces } = require('node:os');
const { startServer, range } = require('../app/server.cjs');
const {generateCertificate} = require('../app/lan-tls.cjs');
const https = require('node:https');
const {IncomingMessage} = require('node:http');

// Trust only the certificate created by this test, including IP verification.
function secureFetch(url,init = {},cert) {
  return new Promise((resolve,reject) => {
    const body = init.body;
    const req = https.request(url,{method:init.method,ca:cert,agent:false,
      headers:{...init.headers,...(body && {'Content-Length':Buffer.byteLength(body)})}},res => {
      const chunks = [];
      res.on('data',chunk => chunks.push(chunk));
      res.on('end',() => resolve(new Response(Buffer.concat(chunks),{status:res.statusCode,headers:res.headers})));
      res.on('error',reject);
    });
    req.on('error',reject); req.end(body);
  });
}

test('byte ranges clamp to file size and reject unsatisfiable ranges', () => {
  assert.deepEqual(range('bytes=2-99',10),[2,9]);
  assert.deepEqual(range('bytes=-4',10),[6,9]);
  assert.equal(range('bytes=10-',10),false);
  assert.equal(range('bytes=3-1',10),false);
});

test('same-computer browser uses a single-use launch ticket and an authenticated session', async t => {
  const files = new Map([['file',{name:'fixture',path:__filename}]]);
  const received = [];
  const server = await startServer({address:'127.0.0.1',files,shared:() => new Set(['file']),
    state:() => ({title:'host'}),control:command => received.push(command)});
  t.after(() => server.close());
  const get = (route,headers) => fetch(server.url+route,{headers});
  const post = (route,body,headers) => fetch(server.url+route,{method:'POST',headers:{Origin:server.url,
    ...(body && {'Content-Type':'application/json'}),...headers},body:body && JSON.stringify(body)});
  const launch = new URL(server.browserUrl());
  const token = new URLSearchParams(launch.hash.slice(1)).get('connect');
  assert.equal(launch.search,'');
  const browserPage = await get('/');
  assert.equal(browserPage.status,200);
  assert.equal((await get('/browser-controls.js')).status,200);
  const wasm = await get('/vendor/signalsmith-stretch.wasm');
  assert.equal(wasm.status,200);
  assert.equal(wasm.headers.get('content-type'),'application/wasm');
  assert.equal(browserPage.headers.get('referrer-policy'),'strict-origin-when-cross-origin');
  assert.match(await browserPage.text(),/<meta name="referrer" content="strict-origin-when-cross-origin">/);
  for (const route of ['/library','/media/file','/state','/capabilities']) assert.equal((await get(route)).status,401);
  assert.equal((await post('/control?action=toggle')).status,403);
  assert.equal((await post('/connect',{token},{Origin:'http://example.invalid'})).status,403);
  assert.equal((await post('/connect',{token:'invalid'})).status,403);
  const response = await post('/connect',{token});
  assert.equal(response.status,200);
  const setCookie = response.headers.get('set-cookie');
  assert.match(setCookie,/HttpOnly; SameSite=Strict; Path=\//);
  assert.equal((await post('/connect',{token})).status,403);
  const headers = {Cookie:setCookie.split(';')[0]};
  assert.deepEqual(await (await get('/state',headers)).json(),{title:'host',control:true});
  const library = await get('/library',headers);
  assert.equal(library.headers.get('referrer-policy'),'no-referrer');
  assert.deepEqual(await library.json(),[{id:'file',name:'fixture'}]);
  assert.equal((await get('/media/file',{...headers,Range:'bytes=0-7'})).status,206);
  assert.equal((await post('/control?action=toggle',null,headers)).status,200);
  assert.deepEqual(received,[{action:'toggle',value:0}]);
  assert.equal((await get('/desktop/file?key='+server.desktopKey,{Range:'bytes=0-7'})).status,206);
});

for (const mode of ['revoke','scope','expire']) {
test(`${mode}: media opened during permission changes is closed before streaming`, {timeout:5000}, async t => {
  let clock = Date.now();
  const server = await startServer({address:'127.0.0.1',files:new Map([['file',{name:'fixture',path:__filename}]]),
    shared:() => new Set(['file']),state:() => ({}),control:() => {},now:()=>clock});
  const opening = Promise.withResolvers(), release = Promise.withResolvers(), closed = Promise.withResolvers();
  t.after(() => { release.resolve(); server.close(); });
  const token = new URLSearchParams(new URL(server.browserUrl()).hash.slice(1)).get('connect');
  const response = await fetch(server.url+'/connect',{method:'POST',headers:{Origin:server.url,'Content-Type':'application/json'},
    body:JSON.stringify({token})});
  assert.equal(response.status,200);

  const open = fs.open;
  let streaming = false;
  t.mock.method(fs,'open',async (...args) => {
    const handle = await open(...args);
    opening.resolve();
    await release.promise;
    return {
      stat:() => handle.stat(),
      createReadStream:options => { streaming = true; return handle.createReadStream(options); },
      close:async () => { await handle.close(); closed.resolve(); }
    };
  });
  const cookie = response.headers.get('set-cookie').split(';')[0];
  const request = assert.rejects(() => fetch(server.url+'/media/file',{headers:{Cookie:cookie}}));
  await opening.promise;
  const id = server.devices()[0].id;
  if (mode === 'revoke') server.permission(id,null);
  else if (mode === 'scope') server.configureDevice(id,{sharedIds:[]});
  else { server.configureDevice(id,{minutes:1}); clock += 60001; server.devices(); }
  release.resolve();
  await Promise.all([request,closed.promise]);
  assert.equal(streaming,false);
});
}

const ip = Object.values(networkInterfaces()).flat().find(entry => !entry.internal && entry.family === 'IPv4')?.address;
for (const mode of ['revoke','scope','expire']) {
  test(`${mode}: permissions are rechecked after a control body finishes uploading`,{timeout:5000},async t => {
    let clock = Date.now();
    const received = [];
    const server = await startServer({address:'127.0.0.1',files:new Map(),shared:()=>new Set(['file']),
      state:()=>({currentId:'file'}),control:command=>received.push(command),now:()=>clock});
    const reading = Promise.withResolvers(), release = Promise.withResolvers();
    t.after(()=>{release.resolve();server.close();});
    const ticket = new URLSearchParams(new URL(server.browserUrl()).hash.slice(1)).get('connect');
    const pairing = await fetch(server.url+'/connect',{method:'POST',headers:{Origin:server.url,'Content-Type':'application/json'},body:JSON.stringify({token:ticket})});
    const cookie = pairing.headers.get('set-cookie').split(';')[0];
    const original = IncomingMessage.prototype[Symbol.asyncIterator];
    const descriptor = Object.getOwnPropertyDescriptor(IncomingMessage.prototype,Symbol.asyncIterator);
    t.after(()=>{ if (descriptor) Object.defineProperty(IncomingMessage.prototype,Symbol.asyncIterator,descriptor); else delete IncomingMessage.prototype[Symbol.asyncIterator]; });
    IncomingMessage.prototype[Symbol.asyncIterator] = async function* () {
      reading.resolve(); await release.promise; yield* original.call(this);
    };
    const request = fetch(server.url+'/control?action=sound',{method:'POST',headers:{Cookie:cookie,Origin:server.url,'Content-Type':'application/json'},body:JSON.stringify({sound:{mode:'rock'}})});
    await reading.promise;
    const id = server.devices()[0].id;
    if (mode === 'revoke') server.permission(id,null);
    else if (mode === 'scope') server.configureDevice(id,{sharedIds:[]});
    else { server.configureDevice(id,{minutes:1}); clock += 60001; }
    release.resolve();
    assert.equal((await request).status,403);
    assert.deepEqual(received,[]);
  });
}
for (const protocol of ['http','https']) {
test(`LAN ${protocol}: expiring codes and sessions, rotation, and device-scoped access`,{skip:!ip},async t => {
  const tls = protocol === 'https' ? await generateCertificate(ip) : null;
  const fetch = tls ? (url,init) => secureFetch(url,init,tls.trust) : globalThis.fetch;
  let clock = Date.now();
  const files = new Map(['a','b'].map(id => [id,{id,name:id,path:__filename,subtitles:[{name:'test',cues:[]}]}]));
  const queue = [{id:'a',index:0,name:'a'},{id:'b',index:1,name:'private title'}];
  const commands = [];
  const server = await startServer({address:ip,protocol,tls,files,shared:()=>new Set(['a','b']),now:()=>clock,
    sessionMinutes:120,codeMinutes:10,state:()=>({currentId:'b',title:'private title',index:1,queue,lists:[{index:0,name:'mixed',ids:['a','b']}]}),control:command=>commands.push(command)});
  t.after(()=>server.close());
  const post = (route,cookie,body) => fetch(server.url+route,{method:'POST',headers:{Origin:server.url,...(cookie && {Cookie:cookie}),...(body && {'Content-Type':'application/json'})},body:body && JSON.stringify(body)});
  const pair = async code => {
    const response = await post('/pair',null,{code});
    assert.equal(response.status,200);
    return response.headers.get('set-cookie').split(';')[0];
  };
  const get = (route,cookie) => fetch(server.url+route,{headers:{Cookie:cookie}});
  const originalCode = server.code;
  const first = await pair(originalCode), second = await pair(originalCode);
  const device = server.devices()[0];
  server.permission(device.id,true);
  server.configureDevice(device.id,{sharedIds:['a']});
  assert.deepEqual(await (await get('/library',first)).json(),[{id:'a',name:'a'}]);
  assert.equal((await get('/media/b',first)).status,404);
  assert.equal((await get('/subtitles/b',first)).status,404);
  assert.equal((await get('/media/b',second)).status,200,'other device retains its own scope');
  const host = await (await get('/state',first)).json();
  assert.equal(host.title,'');
  assert.deepEqual(host.queue,[queue[0]]);
  assert.deepEqual(host.lists,[]);
  assert.equal((await post('/control?action=selectTrack&value=1',first)).status,403);
  assert.equal((await post('/control?action=selectList&value=0',first)).status,403);
  assert.equal((await post('/control?action=toggle',first)).status,403);
  assert.equal((await post('/control?action=selectTrack&value=0',first)).status,200);
  assert.deepEqual(commands,[{action:'selectTrack',value:0}]);
  const revision = (await get('/state',first)).headers.get('X-Onigiri-Library-Revision');
  server.configureDevice(device.id,{sharedIds:[]});
  assert.deepEqual(await (await get('/library',first)).json(),[]);
  assert.notEqual((await get('/state',first)).headers.get('X-Onigiri-Library-Revision'),revision);
  server.configureDevice(device.id,{sharedIds:null});
  assert.equal((await (await get('/library',first)).json()).length,2);
  const issued = server.rotateCode();
  assert.notEqual(issued.code,originalCode);
  assert.equal((await post('/pair',null,{code:originalCode})).status,403);
  assert.equal((await get('/library',first)).status,200,'rotation preserves paired sessions');
  clock += 11*60000;
  assert.equal((await post('/pair',null,{code:issued.code})).status,403,'expired code is refused');
  assert.equal((await get('/library',first)).status,200,'code expiry does not revoke a session');
  server.configureDevice(device.id,{minutes:1});
  clock += 60001;
  assert.equal((await get('/library',first)).status,401);
  assert.equal((await get('/library',second)).status,200);
  assert.equal(server.devices().some(item=>item.id===device.id),false);
  server.setPolicy({sessionMinutes:15,codeMinutes:5});
  const fresh = await pair(server.rotateCode().code);
  clock += 15*60000+1;
  assert.equal((await get('/library',fresh)).status,401,'updated policy applies to new devices');
});
test(`LAN ${protocol}: pairing, sharing, host permissions, and revocation`, {skip:!ip}, async t => {
  const tls = protocol === 'https' ? await generateCertificate(ip) : null;
  const fetch = protocol === 'https' ? (url,init) => secureFetch(url,init,tls.trust) : globalThis.fetch;
  const files = new Map([
    ['file',{name:'fixture',path:__filename,subtitles:[{name:'ja',cues:[{startTime:0,endTime:2,text:'テスト <example>'}]}]}],
    ['private',{name:'private',path:__filename}]
  ]);
  const shared = new Set(['file']);
  const received = [];
  // Omitting protocol explicitly exercises the HTTP default.
  const server = await startServer({address:ip,files,tls,...(protocol === 'https' && {protocol}),shared:() => shared,state:() => ({title:'host'}),control:command => received.push(command)});
  t.after(() => server.close());
  const get = (route,headers) => fetch(server.url+route,{headers});
  const post = (route,headers,body) => fetch(server.url+route,{headers:{Origin:server.url,
    ...(body && {'Content-Type':'application/json'}),...headers},method:'POST',body:body && JSON.stringify(body)});
  assert.equal((await get('/library')).status,401);
  assert.equal((await post('/pair',null,{code:'invalid'})).status,403);
  const pairing = await post('/pair',null,{code:server.code});
  assert.equal(pairing.status,200);
  assert.ok(server.url.startsWith(protocol+'://'));
  if (protocol === 'https') {
    assert.match(pairing.headers.get('set-cookie'),/; Secure/);
    await assert.rejects(() => secureFetch(server.url+'/library'),/self.signed/i);
    await assert.rejects(() => globalThis.fetch(server.url.replace('https:','http:')+'/library'));
  } else assert.doesNotMatch(pairing.headers.get('set-cookie'),/; Secure/);
  const cookie = pairing.headers.get('set-cookie').split(';')[0];
  const headers = {Cookie:cookie};
  const cssResponse = await get('/style.css');
  assert.equal(cssResponse.status,200);
  assert.equal(cssResponse.headers.get('cache-control'),'no-store');
  assert.deepEqual(await (await get('/library',headers)).json(),[{id:'file',name:'fixture'}]);
  assert.equal((await get('/media/private',headers)).status,404);
  assert.equal((await get('/desktop/file?key='+server.desktopKey,headers)).status,404);
  assert.equal((await get('/media/file',{...headers,Range:'bytes=1-11'})).status,206);
  assert.match(await (await get('/subtitles/file?track=0',headers)).text(),/テスト &lt;example&gt;/);
  assert.deepEqual(await (await get('/state',headers)).json(),{control:false});
  assert.equal((await post('/control?action=toggle',headers)).status,403);
  const deviceInfo = server.devices()[0];
  assert.ok(deviceInfo.name);
  const device = deviceInfo.id;
  server.permission(device,true);
  assert.equal((await post('/control?action=seek&value=5',headers)).status,200);
  assert.equal((await post('/control?action=selectTrack&value=2',headers)).status,200);
  assert.equal((await post('/control?action=selectList&value=1',headers)).status,200);
  assert.equal((await post('/control?action=tuning&value=-31.77',headers)).status,200);
  assert.equal((await post('/control?action=ambience',headers,{mode:'ocean',volume:0.4})).status,200);
  assert.equal((await post('/control?action=ambience',headers,{mode:'brown',volume:0.25})).status,200);
  assert.equal((await post('/control?action=ambience',headers,{mode:'forest',volume:0.35})).status,200);
  assert.equal((await post('/control?action=sleep',headers,{minutes:30,finishTrack:true})).status,200);
  assert.equal((await post('/control?action=sleep',headers,{finishTrack:false})).status,200);
  assert.equal((await post('/control?action=sound',headers,{sound:{mode:'rock',enabled:true,pureDirect:false,reverb:15}})).status,200);
  assert.equal((await post('/control?action=selectTrack&value=-1',headers)).status,403);
  assert.equal((await post('/control?action=selectTrack&value=10000',headers)).status,403);
  assert.equal((await post('/control?action=ambience',headers,{mode:'unknown',volume:0.5})).status,403);
  assert.equal((await post('/control?action=sleep',headers,{minutes:999,finishTrack:false})).status,403);
  assert.equal(received.length,10);
  assert.deepEqual(received[0],{action:'seek',value:5});
  assert.deepEqual(received[1],{action:'selectTrack',value:2});
  assert.deepEqual(received[2],{action:'selectList',value:1});
  assert.deepEqual(received[3],{action:'tuning',value:-31.77});
  assert.deepEqual(received[4],{action:'ambience',value:{mode:'ocean',volume:0.4}});
  assert.deepEqual(received[5],{action:'ambience',value:{mode:'brown',volume:0.25}});
  assert.deepEqual(received[6],{action:'ambience',value:{mode:'forest',volume:0.35}});
  assert.deepEqual(received[7],{action:'sleep',value:{minutes:30,finishTrack:true}});
  assert.deepEqual(received[8],{action:'sleep',value:{finishTrack:false}});
  assert.equal(received[9].action,'sound');
  assert.equal(received[9].value.mode,'rock');
  assert.equal(received[9].value.reverb,15);
  assert.equal((await post('/control?action=seek&value=5',{...headers,Origin:'http://evil.invalid'})).status,403);
  server.permission(device,null);
  assert.equal((await get('/media/file',headers)).status,401);
  assert.equal((await post('/control?action=toggle',headers)).status,403);
  server.close();
  await assert.rejects(() => get('/library',headers));
});
}

test('LAN host controls support repeat, shuffleQueue, addAllToQueue and browser UI parity',async (t) => {
  const {readFileSync} = require('node:fs');
  const html = readFileSync(require.resolve('../app/browser.html'),'utf8');
  const browserJs = readFileSync(require.resolve('../app/browser.js'),'utf8');
  assert.match(html,/id="hostShuffle"[^>]*transport-icon-action/);
  assert.match(html,/id="hostRepeat"[^>]*data-repeat="off"/);
  assert.match(html,/id="hostAddAllQueue"/);
  assert.match(html,/id="repeatLocalBtn"[^>]*data-repeat="off"/);
  assert.match(html,/id="playAllLocal"/);
  assert.match(browserJs,/webkitGetAsEntry/);

  const ip = Object.values(networkInterfaces()).flat().find(i => i.family === 'IPv4' && !i.internal)?.address;
  if (!ip) return;
  const received = [];
  const server = await startServer({
    address:ip,
    files:new Map([['a',{name:'A',path:__filename}],['b',{name:'B',path:__filename}]]),
    shared:() => new Set(['a','b']),
    state:() => ({
      currentId:'a',
      index:0,
      repeat:'one',
      shuffle:true,
      queue:[{id:'a',index:0,name:'A'},{id:'b',index:1,name:'B'}],
      lists:[]
    }),
    control:cmd => { received.push(cmd); return true; }
  });
  t.after(() => server.close());
  const req = async (method,p,headers = {},body) => {
    const res = await fetch(server.url+p,{
      method,
      headers:{Origin:server.url,...(body ? {'Content-Type':'application/json'} : {}),...headers},
      body:body ? JSON.stringify(body) : undefined
    });
    return {status:res.status,json:await res.json().catch(() => ({}))};
  };
  const pairRes = await fetch(server.url+'/pair',{
    method:'POST',
    headers:{Origin:server.url,'Content-Type':'application/json'},
    body:JSON.stringify({code:server.code})
  });
  assert.equal(pairRes.status,200);
  const cookie = {Cookie:pairRes.headers.get('set-cookie').split(';')[0]};
  const devId = server.devices()[0]?.id;
  assert.ok(devId);
  server.permission(devId,true);
  server.configureDevice(devId,{sharedIds:['a']});
  assert.equal((await req('GET','/state',cookie)).json.repeat,'one');
  assert.equal((await req('GET','/state',cookie)).json.shuffle,true);
  assert.equal((await req('POST','/control?action=repeat',cookie,{repeat:'all'})).status,200);
  assert.equal((await req('POST','/control?action=repeat',cookie,{repeat:'invalid'})).status,403);
  assert.equal((await req('POST','/control?action=shuffleQueue',cookie)).status,403,'restricted session cannot shuffle unshared queue');
  assert.equal((await req('POST','/control?action=addAllToQueue',cookie)).status,200);
  server.configureDevice(devId,{sharedIds:null});
  assert.equal((await req('POST','/control?action=shuffleQueue',cookie)).status,200);
  assert.equal((await req('POST','/control?action=addAllToQueue',cookie)).status,200);
  assert.deepEqual(received,[
    {action:'repeat',value:'all'},
    {action:'addAllToQueue',value:['a']},
    {action:'shuffleQueue',value:0},
    {action:'addAllToQueue',value:null}
  ]);
});

test('LAN server /control accepts 16-band PEQ sound payload and custom Hz/semitone tuning payload', async t => {
  const { startServer } = require('../app/server.cjs');
  const OnigiriSound = require('../app/sound-settings.js');
  const received = [];
  const server = await startServer({
    address:'127.0.0.1',
    files:new Map([['a',{id:'a',name:'Track A',path:__filename}]]),
    shared:() => new Set(['a']),
    state:() => ({currentId:'a',queue:[{id:'a',index:0,name:'Track A'}],lists:[],index:0,repeat:'off',shuffle:false}),
    control:cmd => received.push(cmd)
  });
  t.after(() => server.close());
  const req = async (method,p,headers = {},body) => {
    const res = await fetch(server.url+p,{
      method,
      headers:{Origin:server.url,...(body ? {'Content-Type':'application/json'} : {}),...headers},
      body:body ? JSON.stringify(body) : undefined
    });
    return {status:res.status,json:await res.json().catch(() => ({}))};
  };
  const token = server.browserUrl().split('#connect=')[1];
  const pairRes = await fetch(server.url+'/connect',{
    method:'POST',
    headers:{Origin:server.url,'Content-Type':'application/json'},
    body:JSON.stringify({token})
  });
  assert.equal(pairRes.status,200);
  const cookie = {Cookie:pairRes.headers.get('set-cookie').split(';')[0]};

  const peqPayload = OnigiriSound.settings({
    peqEnabled:true,
    peqLinearPhase:true,
    peqBands:Array.from({length:16},(_,i) => ({enabled:true,type:'peaking',freq:100+i*500,gain:2,q:1.4,channel:i%2===0?'mid':'side'})),
    crossfeedModel:'bs2b',
    truePeakLimiter:true
  });
  assert.equal((await req('POST','/control?action=sound',cookie,{sound:peqPayload})).status,200);
  assert.equal((await req('POST','/control?action=tuning',cookie,{preset:'custom',hz:432.5,sourceHz:442,semitones:-1})).status,200);
  assert.equal(received[0].action,'sound');
  assert.equal(received[0].value.peqBands.length,16);
  assert.equal(received[1].action,'tuning');
  assert.deepEqual(received[1].value,{preset:'custom',hz:432.5,sourceHz:442,semitones:-1});
});


test('LAN server /control accepts all advanced audio settings and browser.js initializes cleanly with mountSoundControls', async t => {
  const vm = require('node:vm');
  const fs = require('node:fs');
  const path = require('node:path');
  const OnigiriSound = require('../app/sound-settings.js');

  const received = [];
  const server = await startServer({
    address:'127.0.0.1',
    files:new Map([['a',{id:'a',name:'Track A',path:__filename}]]),
    shared:() => new Set(['a']),
    state:() => ({title:'Test', playing:false, sound:OnigiriSound.settings(), lanModes:{relax:true,meditation:true,workout:true}}),
    control:cmd => received.push(cmd)
  });
  t.after(() => server.close());

  const token = server.browserUrl().split('#connect=')[1];
  const pairRes = await fetch(server.url+'/connect', {
    method:'POST',
    headers:{Origin:server.url,'Content-Type':'application/json'},
    body:JSON.stringify({token})
  });
  assert.equal(pairRes.status, 200);
  const cookie = {Origin:server.url, 'Content-Type':'application/json', Cookie:pairRes.headers.get('set-cookie').split(';')[0]};

  const payload = OnigiriSound.settings({
    upsampleFactor:'4x',
    digitalFilter:'min_phase',
    ditherMode:'shaped',
    ditherBits:20,
    multibandEnabled:true,
    multibandLow:-25,
    bassMonoEnabled:true,
    bassMonoFreq:95,
    hearingCalEnabled:true,
    hearingLeft:[1, -1, 0, 2, 3, 1],
    dspChainOrder:['peq', 'dynamics', 'harmonics', 'spatial', 'ir'],
    irPreset:'concert_hall',
    headCircumference:58
  });
  const ctrlRes = await fetch(server.url+'/control?action=sound', {
    method:'POST',
    headers:cookie,
    body:JSON.stringify({sound:payload})
  });
  assert.equal(ctrlRes.status, 200);
  assert.equal(received[0]?.action, 'sound');
  assert.equal(received[0]?.value?.upsampleFactor, '4x');
  assert.equal(received[0]?.value?.irPreset, 'concert_hall');
  assert.equal(received[0]?.value?.headCircumference, 58);

  // Verify browser.js + sound-controls.js + sound-settings.js load cleanly without ReferenceError
  const makeEl = (tag = 'div') => {
    const el = {
      tagName: tag.toUpperCase(), style: {}, dataset: {}, classList: {toggle(){}, add(){}, remove(){}, contains:()=>false},
      children: [], options: [], selectedOptions: [], attributes: {}, value: '', checked: false, hidden: false, open: false, textContent: '',
      setAttribute(k, v) { this.attributes[k] = String(v); },
      getAttribute(k) { return this.attributes[k] ?? null; },
      append(...args) { this.children.push(...args); for (const a of args) if (a?.tagName === 'OPTION') this.options.push(a); },
      replaceChildren(...args) { this.children = [...args]; this.options = args.filter(a => a?.tagName === 'OPTION'); },
      addEventListener() {}, removeEventListener() {},
      querySelector: () => null, querySelectorAll: () => [],
      getContext: () => null
    };
    return el;
  };
  const elements = {};
  const getEl = (id) => (elements[id] ||= makeEl('div'));
  const ctx = vm.createContext({
    console, setTimeout:()=>0, clearTimeout:()=>{}, setInterval:()=>0, clearInterval:()=>{},
    Math, Number, String, Array, Object, JSON, Map, Set, Date, Promise, URL,
    Option: function(t, v) { const o = makeEl('option'); o.textContent = t; o.value = v; return o; },
    window: {},
    addEventListener(){}, removeEventListener(){},
    navigator: {language:'ja-JP', languages:['ja-JP']},
    location: {protocol:'http:', host:new URL(server.url).host, search:''},
    localStorage: {getItem:()=>null, setItem:()=>{}},
    document: {
      getElementById: getEl,
      createElement: (tag) => makeEl(tag),
      querySelector: () => makeEl('div'),
      querySelectorAll: () => [],
      documentElement: makeEl('html'),
      body: makeEl('body'),
      addEventListener() {}
    },
    fetch: async (url) => ({ok:true, headers:{get:()=>null}, json: async () => String(url).includes('/library') ? [] : {queue:[], lists:[], lanModes:{}}}),
    AudioContext: undefined, webkitAudioContext: undefined
  });
  ctx.window = ctx;
  for (const file of ['dsp-core.js', 'locales.js', 'sound-settings.js', 'sound-controls.js', 'browser-controls.js', 'browser.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'app', file), 'utf8'), ctx, {filename: file});
  }
  assert.equal(vm.runInContext('typeof OnigiriSound', ctx), 'object');
  assert.equal(typeof ctx.mountSoundControls, 'function');
});

test('LAN server blocks prototype-pollution gearProfile names, blocks restricted devices from mutating gearProfiles, and accepts >10KB sound payloads', async t => {
  const OnigiriSound = require('../app/sound-settings.js');
  const received = [];
  const server = await startServer({
    address:'127.0.0.1',
    files:new Map([['a',{id:'a',name:'Track A',path:__filename}]]),
    shared:() => new Set(['a']),
    state:() => ({title:'Test', playing:false, queue:[], lists:[], sound:OnigiriSound.settings()}),
    control:cmd => received.push(cmd)
  });
  t.after(() => server.close());

  const token = server.browserUrl().split('#connect=')[1];
  const pairRes = await fetch(server.url+'/connect', {
    method:'POST',
    headers:{Origin:server.url,'Content-Type':'application/json'},
    body:JSON.stringify({token})
  });
  const cookie = {Origin:server.url, 'Content-Type':'application/json', Cookie:pairRes.headers.get('set-cookie').split(';')[0]};

  // 1. Prototype-pollution names must be rejected (403)
  for (const badName of ['__proto__', 'constructor', 'prototype']) {
    const res = await fetch(server.url+'/control?action=gearProfile', {
      method:'POST', headers:cookie,
      body:JSON.stringify({op:'save', name:badName, sound:OnigiriSound.settings()})
    });
    assert.equal(res.status, 403, `Expected 403 for ${badName}`);
  }

  // 2. Payload > 10,000 bytes (5-digit Content-Length <= 32768) must succeed (200)
  const paddedPayload = {sound: OnigiriSound.settings(), padding: 'x'.repeat(11500)};
  const bigRes = await fetch(server.url+'/control?action=sound', {
    method:'POST', headers:cookie,
    body:JSON.stringify(paddedPayload)
  });
  assert.equal(bigRes.status, 200);

  // 3. Restricted device (sharedIds !== null) cannot mutate host gearProfiles, even if addAllToQueue works on empty host queue
  const devId = server.devices()[0].id;
  server.configureDevice(devId, {sharedIds:['a']});
  const restrictedGear = await fetch(server.url+'/control?action=gearProfile', {
    method:'POST', headers:cookie,
    body:JSON.stringify({op:'save', name:'HD 650', sound:OnigiriSound.settings()})
  });
  assert.equal(restrictedGear.status, 403);

  const addQueueRes = await fetch(server.url+'/control?action=addAllToQueue', {
    method:'POST', headers:cookie, body:'{}'
  });
  assert.equal(addQueueRes.status, 200);
});
