const { test } = require('node:test');
const assert = require('node:assert/strict');
const { networkInterfaces } = require('node:os');
const { startServer, range } = require('../app/server.cjs');

test('byte ranges clamp to file size and reject unsatisfiable ranges', () => {
  assert.deepEqual(range('bytes=2-99',10),[2,9]);
  assert.deepEqual(range('bytes=-4',10),[6,9]);
  assert.equal(range('bytes=10-',10),false);
  assert.equal(range('bytes=3-1',10),false);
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
  const post = (route,headers) => fetch(server.url+route,{headers:{Origin:server.url,...headers},method:'POST'});
  assert.equal((await get('/library')).status,401);
  assert.equal((await post('/pair?code=invalid')).status,403);
  const pairing = await post('/pair?code='+server.code);
  assert.equal(pairing.status,200);
  const cookie = pairing.headers.get('set-cookie').split(';')[0];
  const headers = {Cookie:cookie};
  assert.deepEqual(await (await get('/library',headers)).json(),[{id:'file',name:'fixture'}]);
  assert.equal((await get('/media/private',headers)).status,404);
  assert.equal((await get('/desktop/file?key='+server.desktopKey,headers)).status,404);
  assert.equal((await get('/media/file',{...headers,Range:'bytes=1-11'})).status,206);
  assert.match(await (await get('/subtitles/file?track=0',headers)).text(),/テスト &lt;example&gt;/);
  assert.deepEqual(await (await get('/state',headers)).json(),{control:false});
  assert.equal((await post('/control?action=toggle',headers)).status,403);
  const device = server.devices()[0].id;
  server.permission(device,true);
  assert.equal((await post('/control?action=seek&value=5',headers)).status,200);
  assert.deepEqual(received,[{action:'seek',value:5}]);
  assert.equal((await post('/control?action=seek&value=5',{...headers,Origin:'http://evil.invalid'})).status,403);
  server.permission(device,null);
  assert.equal((await get('/media/file',headers)).status,401);
  assert.equal((await post('/control?action=toggle',headers)).status,403);
  server.close();
  await assert.rejects(() => get('/library',headers));
});
