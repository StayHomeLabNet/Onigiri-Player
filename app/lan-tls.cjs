const fs = require('node:fs/promises');
const path = require('node:path');
const {isIP} = require('node:net');
const {generateKeyPair,randomBytes,sign,X509Certificate,createPrivateKey} = require('node:crypto');
const {promisify} = require('node:util');

// Minimal DER encoding for a private CA and an IPv4-only TLS server certificate.
// Cryptographic operations and certificate validation are handled by OpenSSL.
function der(tag, ...parts) {
  const body = Buffer.concat(parts);
  const length = body.length < 128 ? Buffer.from([body.length]) : (() => {
    let hex = body.length.toString(16); if (hex.length % 2) hex = '0'+hex;
    const bytes = Buffer.from(hex,'hex'); return Buffer.concat([Buffer.from([128+bytes.length]),bytes]);
  })();
  return Buffer.concat([Buffer.from([tag]),length,body]);
}
const seq = (...parts) => der(0x30,...parts);
const oid = hex => der(6,Buffer.from(hex,'hex'));
const pem = (name,bytes) => `-----BEGIN ${name}-----\n${bytes.toString('base64').match(/.{1,64}/g).join('\n')}\n-----END ${name}-----\n`;
const time = date => der(0x18,Buffer.from(date.toISOString().replace(/[-:T]/g,'').replace(/\.\d{3}Z$/,'Z')));
function issueCertificate({publicKey,signingKey,name,issuer,ca = false,address}) {
  const algorithm = seq(oid('2a864886f70d01010b'),der(5)); // sha256WithRSAEncryption
  const serial = randomBytes(16); serial[0] &= 0x7f; serial[0] |= 1;
  const extensions = der(0xa3,seq(
    seq(oid('551d13'),der(1,Buffer.from([255])),der(4,ca ? seq(der(1,Buffer.from([255])),der(2,Buffer.from([0]))) : seq())),
    seq(oid('551d0f'),der(1,Buffer.from([255])),der(4,der(3,Buffer.from(ca ? [1,6] : [5,0xa0])))),
    ...(!ca ? [seq(oid('551d25'),der(4,seq(oid('2b06010505070301')))),
      seq(oid('551d11'),der(4,seq(der(0x87,Buffer.from(address.split('.').map(Number))))))] : [])
  ));
  const body = seq(der(0xa0,der(2,Buffer.from([2]))),der(2,serial),algorithm,issuer,
    seq(time(new Date(Date.now()-86400000)),time(new Date(Date.now()+(ca ? 730 : 365)*86400000))),name,
    publicKey.export({type:'spki',format:'der'}),extensions);
  return pem('CERTIFICATE',seq(body,algorithm,der(3,Buffer.from([0]),sign('sha256',body,signingKey))));
}
async function generateCertificate(address) {
  if (isIP(address) !== 4) throw Error('LAN TLS requires an IPv4 address.');
  const generate = () => promisify(generateKeyPair)('rsa',{modulusLength:2048});
  const [authority,server] = await Promise.all([generate(),generate()]);
  const name = label => seq(der(0x31,seq(oid('550403'),der(12,Buffer.from(label)))));
  const issuer = name('Onigiri Player LAN '+randomBytes(8).toString('hex'));
  const trust = issueCertificate({publicKey:authority.publicKey,signingKey:authority.privateKey,name:issuer,issuer,ca:true});
  const cert = issueCertificate({publicKey:server.publicKey,signingKey:authority.privateKey,name:name('Onigiri Player '+address),issuer,address});
  // The CA signing key is deliberately discarded after issuing this certificate.
  return {key:server.privateKey.export({type:'pkcs8',format:'pem'}),cert:cert+trust,trust};
}
async function lanCertificate(root,address) {
  if (isIP(address) !== 4) throw Error('Invalid LAN address.');
  const directory = path.join(root,'lan-certificates');
  await fs.mkdir(directory,{recursive:true,mode:0o700});
  const file = path.join(directory,address+'.json');
  let saved;
  try {
    saved = JSON.parse(await fs.readFile(file,'utf8'));
    const cert = new X509Certificate(saved.cert);
    const authority = new X509Certificate(saved.trust);
    if (cert.checkIP(address) !== address || !cert.checkPrivateKey(createPrivateKey(saved.key)) ||
        !authority.ca || !authority.verify(authority.publicKey) || !cert.verify(authority.publicKey) ||
        Date.parse(cert.validFrom) > Date.now() || Date.parse(cert.validTo) < Date.now()+7*86400000) saved = null;
  } catch (error) { if (error.code && error.code !== 'ENOENT') throw error; saved = null; }
  if (!saved) {
    saved = await generateCertificate(address);
    const temp = file+'.tmp-'+randomBytes(8).toString('hex');
    try { await fs.writeFile(temp,JSON.stringify(saved),{mode:0o600,flag:'wx'}); await fs.rename(temp,file); }
    finally { await fs.rm(temp,{force:true}); }
  }
  if (process.platform !== 'win32') await fs.chmod(file,0o600);
  return {...saved,fingerprint:new X509Certificate(saved.cert).fingerprint256,trustFingerprint:new X509Certificate(saved.trust).fingerprint256};
}
module.exports = {generateCertificate,lanCertificate};
