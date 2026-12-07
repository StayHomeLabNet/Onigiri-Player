const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {X509Certificate,createPrivateKey} = require('node:crypto');
const {lanCertificate} = require('../app/lan-tls.cjs');
const {startServer} = require('../app/server.cjs');
test('LAN identity persists with a matching key, IP SAN, and private file permissions',async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(),'onigiri-tls-test-'));
  t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const first = await lanCertificate(dir,'192.168.1.10');
  const second = await lanCertificate(dir,'192.168.1.10');
  assert.equal(first.fingerprint,second.fingerprint);
  const certificate = new X509Certificate(first.cert);
  assert.equal(certificate.checkIP('192.168.1.10'),'192.168.1.10');
  assert.equal(certificate.checkIP('192.168.1.11'),undefined);
  assert.equal(certificate.checkPrivateKey(createPrivateKey(first.key)),true);
  const authority = new X509Certificate(first.trust);
  assert.equal(authority.ca,true);
  assert.equal(certificate.ca,false);
  assert.equal(certificate.verify(authority.publicKey),true);
  if (process.platform !== 'win32') assert.equal((await fs.stat(path.join(dir,'lan-certificates','192.168.1.10.json'))).mode & 0o777,0o600);
});
test('HTTPS requires a certificate and certificate storage refuses invalid address paths',async () => {
  await assert.rejects(()=>startServer({address:'192.168.1.1',protocol:'https'}),/TLS certificate/);
  await assert.rejects(()=>startServer({address:'192.168.1.1',protocol:'invalid'}),/Invalid LAN protocol/);
  await assert.rejects(()=>lanCertificate('/unused','../../escape'),/Invalid LAN address/);
});
