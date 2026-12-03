const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { networkInterfaces } = require('node:os');
const { startServer, range } = require('../app/server.cjs');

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

test('revoking a media request during file open closes the file before streaming', {timeout:5000}, async t => {
  const server = await startServer({address:'127.0.0.1',files:new Map([['file',{name:'fixture',path:__filename}]]),
    shared:() => new Set(['file']),state:() => ({}),control:() => {}});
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
  server.permission(server.devices()[0].id,null);
  release.resolve();
  await Promise.all([request,closed.promise]);
  assert.equal(streaming,false);
});

const ip = Object.values(networkInterfaces()).flat().find(entry => !entry.internal && entry.family === 'IPv4')?.address;
test('LAN pairing, sharing, host permissions, and revocation', {skip:!ip}, async t => {
  const files = new Map([
    ['file',{name:'fixture',path:__filename,subtitles:[{name:'ja',cues:[{startTime:0,endTime:2,text:'テスト <example>'}]}]}],
    ['private',{name:'private',path:__filename}]
  ]);
  const shared = new Set(['file']);
  const received = [];
  const server = await startServer({address:ip,files,shared:() => shared,state:() => ({title:'host'}),control:command => received.push(command)});
  t.after(() => server.close());
  const get = (route,headers) => fetch(server.url+route,{headers});
  const post = (route,headers,body) => fetch(server.url+route,{headers:{Origin:server.url,
    ...(body && {'Content-Type':'application/json'}),...headers},method:'POST',body:body && JSON.stringify(body)});
  assert.equal((await get('/library')).status,401);
  assert.equal((await post('/pair',null,{code:'invalid'})).status,403);
  const pairing = await post('/pair',null,{code:server.code});
  assert.equal(pairing.status,200);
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
  assert.equal((await post('/control?action=sleep',headers,{minutes:30,finishTrack:true})).status,200);
  assert.equal((await post('/control?action=sound',headers,{sound:{mode:'rock',enabled:true,pureDirect:false,reverb:15}})).status,200);
  assert.equal((await post('/control?action=selectTrack&value=-1',headers)).status,403);
  assert.equal((await post('/control?action=selectTrack&value=10000',headers)).status,403);
  assert.equal((await post('/control?action=ambience',headers,{mode:'unknown',volume:0.5})).status,403);
  assert.equal((await post('/control?action=sleep',headers,{minutes:999,finishTrack:false})).status,403);
  assert.equal(received.length,8);
  assert.deepEqual(received[0],{action:'seek',value:5});
  assert.deepEqual(received[1],{action:'selectTrack',value:2});
  assert.deepEqual(received[2],{action:'selectList',value:1});
  assert.deepEqual(received[3],{action:'tuning',value:-31.77});
  assert.deepEqual(received[4],{action:'ambience',value:{mode:'ocean',volume:0.4}});
  assert.deepEqual(received[5],{action:'ambience',value:{mode:'brown',volume:0.25}});
  assert.deepEqual(received[6],{action:'sleep',value:{minutes:30,finishTrack:true}});
  assert.equal(received[7].action,'sound');
  assert.equal(received[7].value.mode,'rock');
  assert.equal(received[7].value.reverb,15);
  assert.equal((await post('/control?action=seek&value=5',{...headers,Origin:'http://evil.invalid'})).status,403);
  server.permission(device,null);
  assert.equal((await get('/media/file',headers)).status,401);
  assert.equal((await post('/control?action=toggle',headers)).status,403);
  server.close();
  await assert.rejects(() => get('/library',headers));
});
