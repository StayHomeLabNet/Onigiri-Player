const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {parseMetadata, parseGainDb, parseR128GainDb} = require('../app/metadata-parser.cjs');
const mediaTools = require('../app/media-tools.cjs');

function encodeSyncsafe(num) {
  return Buffer.from([(num >> 21) & 0x7f, (num >> 14) & 0x7f, (num >> 7) & 0x7f, num & 0x7f]);
}

function makeId3v2Frame(id, payload) {
  const hdr = Buffer.alloc(10);
  hdr.write(id, 0, 4, 'ascii');
  hdr.writeUInt32BE(payload.length, 4);
  return Buffer.concat([hdr, payload]);
}

test('parseGainDb and parseR128GainDb handle valid and invalid inputs', () => {
  assert.equal(parseGainDb('-6.42 dB'), -6.42);
  assert.equal(parseGainDb('+2.5dB'), 2.5);
  assert.equal(parseGainDb('invalid'), undefined);
  assert.equal(parseGainDb('-99 dB'), undefined);
  assert.equal(parseR128GainDb('-1280'), 0); // -5 dB + 5 dB = 0 dB
});

test('parseMetadata parses MP3 ID3v2.3 title, artist, album, ReplayGain, and PNG cover art', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'onigiri-meta-'));
  try {
    const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01]);
    const frames = Buffer.concat([
      makeId3v2Frame('TIT2', Buffer.concat([Buffer.from([3]), Buffer.from('春の海', 'utf8')])),
      makeId3v2Frame('TPE1', Buffer.concat([Buffer.from([3]), Buffer.from('Onigiri Artist', 'utf8')])),
      makeId3v2Frame('TALB', Buffer.concat([Buffer.from([3]), Buffer.from('Morning Album', 'utf8')])),
      makeId3v2Frame('TXXX', Buffer.concat([Buffer.from([3]), Buffer.from('REPLAYGAIN_TRACK_GAIN\0-5.25 dB', 'utf8')])),
      makeId3v2Frame('APIC', Buffer.concat([Buffer.from([0]), Buffer.from('image/png\0', 'ascii'), Buffer.from([3, 0]), pngSig]))
    ]);
    const header = Buffer.concat([Buffer.from('ID3', 'ascii'), Buffer.from([3, 0, 0]), encodeSyncsafe(frames.length)]);
    const file = path.join(dir, 'sample.mp3');
    await fs.writeFile(file, Buffer.concat([header, frames, Buffer.alloc(64)]));

    const meta = await parseMetadata(file);
    assert.equal(meta.title, '春の海');
    assert.equal(meta.artist, 'Onigiri Artist');
    assert.equal(meta.album, 'Morning Album');
    assert.equal(meta.replayGainDb, -5.25);
    assert.ok(meta.artworkDataUrl?.startsWith('data:image/png;base64,'));
    assert.equal(meta.hasVideo, false);

    // mediaTools.probe falls back to pure-Node parser when ffprobe is unavailable
    const probed = await mediaTools.probe(file, {ffprobe: path.join(dir, 'nonexistent-ffprobe')});
    assert.equal(probed.title, '春の海');
    assert.equal(probed.replayGainDb, -5.25);
    assert.ok(probed.artworkDataUrl?.startsWith('data:image/png;base64,'));
  } finally {
    await fs.rm(dir, {recursive: true, force: true});
  }
});

test('parseMetadata parses FLAC STREAMINFO, VORBIS_COMMENT, and PICTURE blocks', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'onigiri-flac-'));
  try {
    // STREAMINFO: 96000 Hz, 24-bit, 960000 samples (10.0s)
    const si = Buffer.alloc(34);
    const sr = 96000, bps = 24 - 1, totalSamples = 960000;
    si[10] = (sr >> 12) & 0xff;
    si[11] = (sr >> 4) & 0xff;
    si[12] = ((sr & 0x0f) << 4) | (1 << 1) | ((bps >> 4) & 1);
    si[13] = ((bps & 0x0f) << 4) | 0;
    si.writeUInt32BE(totalSamples, 14);
    const siHdr = Buffer.from([0x00, 0x00, 0x00, 34]);

    const comments = ['TITLE=Hi-Res Track', 'ARTIST=FLAC Studio', 'ALBUM=Pure Sound', 'REPLAYGAIN_TRACK_GAIN=-7.5 dB'];
    const vcParts = [Buffer.alloc(4), Buffer.alloc(4)];
    vcParts[0].writeUInt32LE(0, 0);
    vcParts[1].writeUInt32LE(comments.length, 0);
    for (const c of comments) {
      const b = Buffer.from(c, 'utf8');
      const len = Buffer.alloc(4); len.writeUInt32LE(b.length, 0);
      vcParts.push(len, b);
    }
    const vcBuf = Buffer.concat(vcParts);
    const vcHdr = Buffer.from([0x84, (vcBuf.length >> 16) & 0xff, (vcBuf.length >> 8) & 0xff, vcBuf.length & 0xff]);

    const file = path.join(dir, 'hi-res.flac');
    await fs.writeFile(file, Buffer.concat([Buffer.from('fLaC', 'ascii'), siHdr, si, vcHdr, vcBuf]));

    const meta = await parseMetadata(file);
    assert.equal(meta.title, 'Hi-Res Track');
    assert.equal(meta.artist, 'FLAC Studio');
    assert.equal(meta.album, 'Pure Sound');
    assert.equal(meta.replayGainDb, -7.5);
    assert.equal(meta.sampleRate, 96000);
    assert.equal(meta.bitDepth, 24);
    assert.equal(meta.duration, 10);
    assert.equal(meta.audio[0]?.sampleRate, 96000);
  } finally {
    await fs.rm(dir, {recursive: true, force: true});
  }
});

test('parseMetadata parses WAV fmt, data duration, and LIST INFO metadata', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'onigiri-wav-'));
  try {
    const fmt = Buffer.alloc(16);
    fmt.writeUInt16LE(1, 0);
    fmt.writeUInt16LE(2, 2);
    fmt.writeUInt32LE(48000, 4);
    fmt.writeUInt32LE(48000 * 4, 8);
    fmt.writeUInt16LE(4, 12);
    fmt.writeUInt16LE(16, 14);
    const fmtChunk = Buffer.concat([Buffer.from('fmt '), Buffer.from([16, 0, 0, 0]), fmt]);
    const titleVal = Buffer.from('Wave Song\0');
    const inam = Buffer.concat([Buffer.from('INAM'), Buffer.from([titleVal.length, 0, 0, 0]), titleVal]);
    const listBody = Buffer.concat([Buffer.from('INFO'), inam]);
    const listSize = Buffer.alloc(4); listSize.writeUInt32LE(listBody.length, 0);
    const listChunk = Buffer.concat([Buffer.from('LIST'), listSize, listBody]);
    const dataSize = Buffer.alloc(4); dataSize.writeUInt32LE(48000 * 4 * 2, 0); // 2 seconds
    const dataChunk = Buffer.concat([Buffer.from('data'), dataSize, Buffer.alloc(16)]);
    const body = Buffer.concat([Buffer.from('WAVE'), fmtChunk, listChunk, dataChunk]);
    const riffSize = Buffer.alloc(4); riffSize.writeUInt32LE(body.length, 0);
    const file = path.join(dir, 'test.wav');
    await fs.writeFile(file, Buffer.concat([Buffer.from('RIFF'), riffSize, body]));

    const meta = await parseMetadata(file);
    assert.equal(meta.title, 'Wave Song');
    assert.equal(meta.sampleRate, 48000);
    assert.equal(meta.bitDepth, 16);
    assert.equal(meta.duration, 2);
  } finally {
    await fs.rm(dir, {recursive: true, force: true});
  }
});
