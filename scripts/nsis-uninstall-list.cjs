const fs = require('node:fs');
const path = require('node:path');

function uninstallCommands(root, parts = []) {
  const commands = [];
  for (const entry of fs.readdirSync(path.join(root, ...parts), {withFileTypes:true})) {
    if (/[\r\n"\\]/.test(entry.name)) throw Error('Unsupported installer file name');
    const child = [...parts, entry.name];
    const target = '$INSTDIR\\' + child.join('\\').replaceAll('$', () => '$$');
    if (entry.isDirectory()) {
      commands.push(...uninstallCommands(root, child), `  RMDir "${target}"`);
    } else if (entry.isFile()) {
      commands.push(`  Delete "${target}"`);
    } else {
      throw Error('Unsupported installer file type');
    }
  }
  return commands;
}

process.stdout.write(uninstallCommands(process.argv[2]).join('\n') + '\n');
