const test = require('node:test');
const assert = require('node:assert/strict');
const {createInstaller} = require('../app/tts-install.cjs');
test('installer rejects unknown providers and relative executables without starting a process',async () => {
  let started = false;
  const installer = createInstaller({root:'/tmp/unused-onigiri-tts',spawnProcess:() => { started = true; }});
  await assert.rejects(installer.install('untrusted','/usr/bin/python3'),/Unknown/);
  await assert.rejects(installer.install('qwen06','python; echo hello'),/Python/);
  assert.equal(started,false);
});
