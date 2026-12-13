'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const tts = require('../app/tts.cjs');
const fs = require('node:fs');
const vm = require('node:vm');
const {EventEmitter} = require('node:events');

function workerFixture() {
  const source = fs.readFileSync(require.resolve('../app/tts.cjs'),'utf8');
  const code = source.slice(source.indexOf('function qwenWorker('),source.indexOf('async function qwenSpeak('));
  const children = [], timers = new Set();
  const context = {qwenScript:'test',qwenWorkers:new Map(),activeChildren:new Set(),
    spawn:() => {
      const child = new EventEmitter(); child.stdout = new EventEmitter(); child.stderr = new EventEmitter();
      child.stdin = new EventEmitter(); child.stdin.write = () => {};
      children.push(child); return child;
    },stopChild:child=>{child.killed=true;},
    setTimeout:callback=>{timers.add(callback);return callback;},clearTimeout:timer=>timers.delete(timer)};
  vm.runInNewContext(code+';globalThis.getWorker=()=>qwenWorker("python","model");',context);
  return {context,children,timers};
}
test('Qwen exit without response rejects active and queued requests, then starts a new worker',async () => {
  const {context,children,timers} = workerFixture();
  const worker = context.getWorker();
  const first = assert.rejects(worker.request({text:'one'}),/stopped/);
  const second = assert.rejects(worker.request({text:'two'}),/stopped/);
  children[0].emit('close',0);
  await Promise.all([first,second]);
  assert.equal(timers.size,0);
  assert.notEqual(context.getWorker(),worker);
});
test('Qwen timeout kills a stalled worker and releases the queue',async () => {
  const {context,children,timers} = workerFixture();
  const worker = context.getWorker();
  const pending = assert.rejects(worker.request({text:'one'}),/timed out/);
  [...timers][0]();
  await pending;
  assert.equal(children[0].killed,true);
  assert.equal(timers.size,0);
});
test('Qwen broken stdin rejects the request instead of leaving speech pending',async () => {
  const {context,children} = workerFixture();
  const pending = assert.rejects(context.getWorker().request({text:'one'}),/broken pipe/);
  children[0].stdin.emit('error',Error('broken pipe'));
  await pending;
});

test('Japanese workout readings preserve anatomical meaning and leave English unchanged', () => {
  assert.equal(tts.speechText('仰向けで腰を床に近づけ、呼吸を止めずに手足を動かします。'), 'あおむけでこしをゆかに近づけ、こきゅうを止めずにてあしを動かします。');
  assert.equal(tts.speechText('四つ這いで対角の手足を伸ばし、骨盤を安定させます。'), 'よつばいでたいかくのてあしを伸ばし、こつばんを安定させます。');
  assert.equal(tts.speechText('サイドプランク（右）'), 'サイドプランク、みぎ');
  assert.equal(tts.speechText('Keep your form.','en'), 'Keep your form.');
});

test('TTS catalog contains native, local and cloud providers', () => {
  assert.equal(tts.providers.native.kind,'native');
  assert.equal(tts.providers.piper.kind,'local');
  assert.equal(tts.providers.qwen06.kind,'local');
  assert.equal(tts.providers.google.kind,'cloud');
});

test('machine diagnosis recommends a safe local fallback', () => {
  const machine = tts.diagnoseMachine();
  assert.ok(machine.memoryGB > 0);
  assert.ok(machine.cpuCount > 0);
  assert.ok(['low','medium','high'].includes(machine.score));
  const recommended = tts.recommendation({machine,providers:{}});
  assert.ok(machine.memoryGB >= 8 ? ['qwen06','native'].includes(recommended) : recommended === 'native');
});

test('TTS detection never exposes cloud credentials', async () => {
  const result = await tts.detect({userData:'/tmp/onigiri-test-tts',readCredentials:async () => ({'tts:google':'secret'})});
  assert.equal(result.providers.google.state,'ready');
  assert.equal(Object.hasOwn(result.providers.google,'key'),false);
});

test('native TTS synthesis stays in the renderer and never handles credentials', async () => {
  const result = await tts.synthesize({id:'native',text:'テスト',language:'ja',style:'bright'});
  assert.deepEqual(result,{ok:true,mode:'native',text:'テスト',language:'ja',style:'bright'});
});

test('TTS catalog includes VOICEVOX, AivisSpeech, COEIROINK, and Kokoro', () => {
  assert.equal(tts.providers.kokoro.kind,'local');
  assert.equal(tts.providers.voicevox.kind,'local-api');
  assert.equal(tts.providers.aivis.kind,'local-api');
  assert.equal(tts.providers.coeiroink.kind,'local-api');
});

test('VOICEVOX, AivisSpeech, and COEIROINK synthesize audio via local REST APIs', async () => {
  const realFetch = globalThis.fetch;
  const wav = Buffer.from('RIFFdemo');
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u.endsWith('/v1/speakers')) return { ok: true, json: async () => [{ speakerUuid: 'u1', styles: [{ styleId: 0 }] }] };
    if (u.endsWith('/speakers')) return { ok: true, json: async () => [{ name: 'Speaker', styles: [{ id: 1 }] }] };
    if (u.includes('/audio_query')) return { ok: true, json: async () => ({ speedScale: 1 }) };
    if (u.includes('/synthesis') || u.includes('/v1/synthesis')) {
      assert.equal(init?.method, 'POST');
      return { ok: true, arrayBuffer: async () => wav.buffer.slice(wav.byteOffset, wav.byteOffset + wav.byteLength) };
    }
    throw Error('Unexpected URL: ' + u);
  };
  try {
    for (const id of ['voicevox','aivis','coeiroink']) {
      const res = await tts.synthesize({id,text:'テスト',language:'ja',style:'calm'});
      assert.equal(res.ok, true);
      assert.equal(res.mime, 'audio/wav');
      assert.equal(res.data, wav.toString('base64'));
    }
  } finally {
    globalThis.fetch = realFetch;
  }
});
