const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {detectTools} = require('../app/media-tools.cjs');

test('detects the guided Whisper installation and preserves configured paths', async t => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(),'onigiri-detect-test-'));
  t.after(() => fs.rm(home,{recursive:true,force:true}));
  const root = path.join(home,'Onigiri-Tools');
  const binary = path.join(root,'whisper.cpp','build','bin','whisper-cli');
  const model = path.join(root,'ggml-base.bin');
  await fs.mkdir(path.dirname(binary),{recursive:true});
  await fs.writeFile(binary,'test');
  await fs.writeFile(model,'test');
  const options = {home,platform:'darwin',systemDirectories:[],find:async () => ''};
  assert.deepEqual(await detectTools({},options),{whisper:binary,whisperModel:model});
  assert.deepEqual(await detectTools({whisper:'/custom/cli',whisperModel:'/custom/model'},options),{});
});

test('detects previous command output in Downloads', async t => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(),'onigiri-detect-test-'));
  t.after(() => fs.rm(home,{recursive:true,force:true}));
  const root = path.join(home,'Downloads');
  const binary = path.join(root,'whisper.cpp','build','bin','whisper-cli');
  const model = path.join(root,'ggml-base.bin');
  await fs.mkdir(path.dirname(binary),{recursive:true});
  await fs.writeFile(binary,'test');
  await fs.writeFile(model,'test');
  assert.deepEqual(await detectTools({},{home,platform:'darwin',systemDirectories:[],find:async () => ''}),{whisper:binary,whisperModel:model});
});

test('finds Windows ZIP executables and Linux builds in downloaded folders', async t => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(),'onigiri-detect-test-'));
  t.after(() => fs.rm(home,{recursive:true,force:true}));
  const root = path.join(home,'Downloads','whisper-bin-x64');
  await fs.mkdir(path.join(root,'bin'),{recursive:true});
  await fs.writeFile(path.join(root,'bin','whisper-cli.exe'),'test');
  const options = {home,find:async () => '',systemDirectories:[]};
  assert.equal((await detectTools({},{...options,platform:'win32'})).whisper,path.join(root,'bin','whisper-cli.exe'));
  const linux = path.join(home,'Downloads','source','build','bin','whisper-cli');
  await fs.mkdir(path.dirname(linux),{recursive:true});
  await fs.writeFile(linux,'test');
  assert.equal((await detectTools({},{...options,platform:'linux'})).whisper,linux);
});

test('finds the official Windows Whisper ZIP Release layout', async t => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(),'onigiri-detect-test-'));
  t.after(() => fs.rm(home,{recursive:true,force:true}));
  const whisper = path.join(home,'Downloads','whisper-b5907-x64','Release','whisper-cli.exe');
  await fs.mkdir(path.dirname(whisper),{recursive:true});
  await fs.writeFile(whisper,'test');
  assert.deepEqual(await detectTools({},{home,platform:'win32',find:async () => ''}),{whisper});
});

test('finds both WinGet FFmpeg tools without a refreshed PATH', async t => {
  const home = await fs.mkdtemp(path.join(os.tmpdir(),'onigiri-detect-test-'));
  t.after(() => fs.rm(home,{recursive:true,force:true}));
  const winGet = path.join(home,'WinGet');
  const bin = path.join(winGet,'Packages','Gyan.FFmpeg_Microsoft.Winget.Source_test','ffmpeg-9.1-full_build','bin');
  const ffmpeg = path.join(bin,'ffmpeg.exe'), ffprobe = path.join(bin,'ffprobe.exe');
  await fs.mkdir(bin,{recursive:true});
  await Promise.all([fs.writeFile(ffmpeg,'test'),fs.writeFile(ffprobe,'test')]);
  assert.deepEqual(await detectTools({},{home,platform:'win32',winGetRoots:[winGet],find:async () => ''}),{ffmpeg,ffprobe});
});
