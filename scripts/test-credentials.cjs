const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {createCredentialStore} = require('../app/credential-store.cjs');
const {searchVideos} = require('../app/services.cjs');

test('credential writes are merged, private and recoverable after OS storage errors', async t => {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(),'onigiri-credentials-test-'));
  t.after(() => fs.rm(folder,{recursive:true,force:true}));
  const file = path.join(folder,'credentials.enc');
  const sealed = new Map();
  let available = false;
  const safeStorage = {
    getSelectedStorageBackend: () => 'gnome_libsecret',
    isAsyncEncryptionAvailable: async () => available,
    async encryptStringAsync(text) {
      const ciphertext = 'sealed-'+sealed.size;
      sealed.set(ciphertext,text);
      return Buffer.from(ciphertext);
    },
    async decryptStringAsync(bytes) { return {result:sealed.get(bytes.toString())}; }
  };
  const store = createCredentialStore(file,safeStorage);
  assert.deepEqual(await store.read(),{});
  await store.clearKeys(['ai:openai','key']);
  assert.deepEqual(await fs.readdir(folder),[]);
  await assert.rejects(store.write({key:'synthetic-youtube-key'}),/credential store is unavailable/);
  assert.deepEqual(await fs.readdir(folder),[]);
  available = true;
  await Promise.all([store.write({key:'synthetic-youtube-key'}),store.write({'ai:openai':'synthetic-ai-key'})]);
  assert.deepEqual(await store.read(),{key:'synthetic-youtube-key','ai:openai':'synthetic-ai-key'});
  assert.match(await fs.readFile(file,'utf8'),/^sealed-/);
  if (process.platform !== 'win32') {
    await fs.chmod(file,0o644);
    await store.read();
    assert.equal((await fs.stat(file)).mode & 0o777,0o600);
  }
  available = false;
  await assert.rejects(store.read(),/credential store is unavailable/);
  await assert.rejects(store.write({key:undefined}),/credential store is unavailable/);
  available = true;
  assert.equal((await store.read()).key,'synthetic-youtube-key');
  await store.write({key:undefined});
  assert.deepEqual(await store.read(),{'ai:openai':'synthetic-ai-key'});
  await store.write({key:'keep-youtube','ai:gemini':'remove-gemini'});
  await store.clearKeys(['ai:openai','ai:gemini']);
  assert.deepEqual(await store.read(),{key:'keep-youtube'});
  await store.clearKeys(['key','client','refresh']);
  assert.deepEqual(await store.read(),{});
  assert.deepEqual(await fs.readdir(folder),['credentials.enc']);
});

test('YouTube API credentials travel in a header and provider text stays out of errors', async t => {
  t.mock.method(globalThis,'fetch',async (url,init) => {
    assert.equal(new URL(url).origin,'https://www.googleapis.com');
    assert.equal(new URL(url).searchParams.has('key'),false);
    assert.equal(init.headers['x-goog-api-key'],'synthetic-youtube-key');
    assert.equal(init.redirect,'error');
    return Response.json({error_description:'synthetic-youtube-key'},{status:400});
  });
  await assert.rejects(searchVideos('test','synthetic-youtube-key'),{message:'HTTP 400'});
});
