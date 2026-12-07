const fs = require('node:fs/promises');
const {createReadStream} = require('node:fs');
const {createHash} = require('node:crypto');
const path = require('node:path');
const {version} = require('../app/package.json');

async function main() {
  const directory = path.resolve(process.env.ONIGIRI_DIST_DIR || path.join(__dirname,'..','dist'));
  const names = [];
  for (const arch of ['arm64','x64']) {
    for (const suffix of ['dmg','zip']) names.push(`Onigiri-Player-${version}-macOS-${arch}.${suffix}`);
    names.push(`Onigiri-Player-${version}-Windows-${arch}-Setup.exe`,`Onigiri-Player-${version}-Windows-${arch}.zip`,
      `Onigiri-Player-${version}-Linux-${arch}.tar.gz`);
  }
  const lines = await Promise.all(names.sort().map(async name => {
    const file = path.join(directory,name);
    if (!(await fs.stat(file)).isFile()) throw Error('Release package missing: '+name);
    const hash = createHash('sha256');
    for await (const chunk of createReadStream(file)) hash.update(chunk);
    return hash.digest('hex')+'  '+name;
  }));
  const output = path.join(directory,`Onigiri-Player-${version}-SHA256SUMS.txt`);
  await fs.writeFile(output,lines.join('\n')+'\n');
  console.log(output);
}
main().catch(error => { console.error(error.message); process.exitCode=1; });
