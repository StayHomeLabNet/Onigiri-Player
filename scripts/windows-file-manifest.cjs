const fs = require('node:fs');
const path = require('node:path');
function installedFiles(root,parts = []) {
  return fs.readdirSync(path.join(root,...parts),{withFileTypes:true}).flatMap(entry => {
    if (/[\r\n"\\:]/.test(entry.name)) throw Error('Unsupported release file name');
    const next = [...parts,entry.name];
    if (entry.isDirectory()) return installedFiles(root,next);
    if (!entry.isFile()) throw Error('Links are not allowed in Windows release bundles');
    return [next.join('/')];
  });
}
if (require.main === module) {
  const root = process.argv[2];
  const files = installedFiles(root).filter(file => file !== 'installed-files.json');
  fs.writeFileSync(path.join(root,'installed-files.json'),JSON.stringify({app:'onigiri-player',files:[...files,'installed-files.json']}));
}
module.exports = {installedFiles};
