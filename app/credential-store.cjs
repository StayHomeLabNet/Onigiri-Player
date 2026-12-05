const fs = require('node:fs/promises');
const {constants} = require('node:fs');
const {randomUUID} = require('node:crypto');

function createCredentialStore(file, safeStorage, platform = process.platform) {
  let writes = Promise.resolve();
  const storageError = () => Error('The OS credential store is unavailable.');
  async function requireEncryption() {
    if (!await safeStorage.isAsyncEncryptionAvailable() ||
        (platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text')) {
      throw storageError();
    }
  }
  async function read() {
    let source;
    try {
      source = await fs.open(file,constants.O_RDONLY | (constants.O_NOFOLLOW || 0) | (constants.O_NONBLOCK || 0));
    } catch (error) {
      if (error.code === 'ENOENT') return {};
      throw storageError();
    }
    try {
      const stat = await source.stat();
      if (!stat.isFile()) throw storageError();
      if (platform !== 'win32' && (stat.mode & 0o777) !== 0o600) await source.chmod(0o600);
      await requireEncryption();
      const {result} = await safeStorage.decryptStringAsync(await source.readFile());
      const saved = JSON.parse(result);
      if (!saved || typeof saved !== 'object' || Array.isArray(saved)) throw storageError();
      return saved;
    } catch {
      throw storageError();
    } finally {
      await source.close().catch(() => {});
    }
  }
  function write(patch, skipUnchanged = false) {
    writes = writes.catch(() => {}).then(async () => {
      const temp = file+'.'+randomUUID()+'.tmp';
      try {
        const previous = await read();
        if (skipUnchanged && Object.keys(patch).every(key => !Object.hasOwn(previous,key))) return;
        const saved = {...previous,...patch};
        await requireEncryption();
        const encrypted = await safeStorage.encryptStringAsync(JSON.stringify(saved));
        await fs.writeFile(temp,encrypted,{mode:0o600,flag:'wx'});
        await fs.rename(temp,file);
      } catch {
        await fs.rm(temp,{force:true}).catch(() => {});
        throw storageError();
      }
    });
    return writes;
  }
  function clearKeys(keys) {
    return write(Object.fromEntries(keys.map(key => [key,undefined])),true);
  }
  return {read,write,clearKeys};
}

module.exports = {createCredentialStore};
