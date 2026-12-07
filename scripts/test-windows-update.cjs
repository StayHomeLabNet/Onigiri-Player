const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {execFile} = require('node:child_process');
const {promisify} = require('node:util');
const {installedFiles} = require('./windows-file-manifest.cjs');
const run = promisify(execFile);
const repository = path.resolve(__dirname,'..');
const powershell = process.env.ONIGIRI_TEST_POWERSHELL || (process.platform === 'win32' ? 'powershell.exe' : '');

test('Windows manifest inventories shipped files without claiming user additions',async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(),'onigiri-manifest-'));
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  await fs.mkdir(path.join(root,'resources','app'),{recursive:true});
  await fs.writeFile(path.join(root,'resources','app','package.json'),'{}');
  await fs.writeFile(path.join(root,'new-library.dll'),'binary');
  const shipped = installedFiles(root);
  await fs.writeFile(path.join(root,'personal-model.bin'),'personal');
  assert.deepEqual(shipped.sort(),['new-library.dll','resources/app/package.json']);
});
for (const mode of ['portable','setup','rollback','setup-rollback']) {
  test(`Windows update ${mode}: real ZIP extraction and file operations`,{skip:!powershell},async t => {
    const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'onigiri-win-test-')));
    t.after(()=>fs.rm(root,{recursive:true,force:true}));
    const target = path.join(root,'Onigiri Player');
    const source = path.join(root,'source','Onigiri Player');
    await fs.mkdir(path.join(source,'resources','app'),{recursive:true});
    await fs.mkdir(target);
    await fs.writeFile(path.join(target,'personal-model.bin'),'personal model');
    await fs.writeFile(path.join(target,'Onigiri Player.exe'),'old executable');
    await fs.writeFile(path.join(source,'Onigiri Player.exe'),'new executable');
    await fs.writeFile(path.join(source,'new-library.dll'),'new binary');
    await fs.copyFile(path.join(repository,'app','package.json'),path.join(source,'resources','app','package.json'));
    await fs.copyFile(path.join(repository,'app','uninstall-windows.ps1'),path.join(source,'resources','app','uninstall-windows.ps1'));
    await run(process.execPath,[path.join(__dirname,'windows-file-manifest.cjs'),source]);
    if (mode.includes('setup')) await fs.writeFile(path.join(target,'Uninstall.exe'),'old uninstaller');
    await run(powershell,['-NoLogo','-NoProfile','-Command','Compress-Archive -LiteralPath $env:ONIGIRI_TEST_SOURCE -DestinationPath $env:ONIGIRI_TEST_ARCHIVE'],{
      env:{...process.env,ONIGIRI_TEST_SOURCE:source,ONIGIRI_TEST_ARCHIVE:path.join(root,'new.zip')}});
    const result = await run(powershell,['-NoLogo','-NoProfile','-File',path.join(__dirname,'windows-update-test.ps1'),'-Repository',repository,'-Root',root,
      ...(mode.includes('setup') ? ['-Setup'] : []),...(mode.includes('rollback') ? ['-FailStart'] : [])]);
    assert.match(result.stdout,/checks passed/);
  });
}
