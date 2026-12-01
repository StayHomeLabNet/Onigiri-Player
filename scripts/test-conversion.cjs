const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {execFile} = require('node:child_process');
const {promisify} = require('node:util');
const {createConverter,probe} = require('../app/media-tools.cjs');

test('real FFmpeg converts an MPEG video for concurrent requesters and reuses its output', async t => {
  const ffmpeg = process.env.ONIGIRI_TEST_FFMPEG;
  const ffprobe = process.env.ONIGIRI_TEST_FFPROBE;
  if (!ffmpeg || !ffprobe) return t.skip('Set ONIGIRI_TEST_FFMPEG and ONIGIRI_TEST_FFPROBE to test real conversion');
  const dir = await fs.mkdtemp(path.join(os.tmpdir(),'onigiri-convert-test-'));
  t.after(() => fs.rm(dir,{recursive:true,force:true}));
  const source = path.join(dir,'日本語 ファイル.mpg');
  await promisify(execFile)(ffmpeg,['-loglevel','error','-f','lavfi','-i','testsrc2=size=320x180:rate=25','-f','lavfi','-i',
    'sine=frequency=440','-t','1','-c:v','mpeg2video','-c:a','mp2',source]);
  const converter = createConverter(dir,() => ({convert:true,ffmpeg,ffprobe}));
  const signal = new AbortController().signal;
  const [first,second] = await Promise.all([converter.prepare(source,null,signal),converter.prepare(source,null,signal)]);
  assert.equal(first,second);
  assert.equal(await converter.prepare(source,null,signal),first);
  const stream = await probe(first,{ffprobe});
  assert.equal(stream.hasVideo,true);
  assert.equal(stream.audio[0].codec,'aac');
  assert.ok(stream.duration >= 1);
});
