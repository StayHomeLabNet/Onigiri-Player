'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const tts = require('../app/tts.cjs');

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
