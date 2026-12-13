const fs = require('node:fs/promises');
const path = require('node:path');

const MAX_ARTWORK_BYTES = 4 * 1024 * 1024;
const VIDEO_EXTS = new Set(['.mp4', '.m4v', '.mov', '.mkv', '.webm', '.avi', '.wmv', '.ts', '.mpg', '.mpeg', '.ogv']);

function parseGainDb(raw) {
  if (raw == null) return undefined;
  const match = String(raw).trim().match(/^([+-]?\d+(?:\.\d+)?)\s*(?:dB)?$/i);
  if (!match) return undefined;
  const num = Number(match[1]);
  return Number.isFinite(num) && num >= -30 && num <= 24 ? num : undefined;
}

function parseR128GainDb(raw) {
  const num = Number(String(raw ?? '').trim());
  if (!Number.isFinite(num)) return undefined;
  // R128 Q7.8 fixed point relative to -23 LUFS; shift +5 dB to align with ReplayGain (-18 LUFS)
  const db = num / 256 + 5;
  return db >= -30 && db <= 24 ? Number(db.toFixed(2)) : undefined;
}

function syncsafe32(buf, offset) {
  return ((buf[offset] & 0x7f) << 21) | ((buf[offset + 1] & 0x7f) << 14) |
    ((buf[offset + 2] & 0x7f) << 7) | (buf[offset + 3] & 0x7f);
}

function decodeId3Text(buf, encoding) {
  if (!buf.length) return '';
  if (encoding === 0) return buf.toString('latin1').replace(/\0+$/g, '').trim();
  if (encoding === 3) return buf.toString('utf8').replace(/\0+$/g, '').trim();
  if (encoding === 2) {
    const swapped = Buffer.allocUnsafe(buf.length - (buf.length % 2));
    for (let i = 0; i + 1 < buf.length; i += 2) { swapped[i] = buf[i + 1]; swapped[i + 1] = buf[i]; }
    return swapped.toString('utf16le').replace(/\0+$/g, '').trim();
  }
  // encoding === 1: UTF-16 with BOM
  let offset = 0, bigEndian = false;
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) { offset = 2; bigEndian = true; }
  else if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) { offset = 2; bigEndian = false; }
  const slice = buf.subarray(offset);
  if (bigEndian) {
    const swapped = Buffer.allocUnsafe(slice.length - (slice.length % 2));
    for (let i = 0; i + 1 < slice.length; i += 2) { swapped[i] = slice[i + 1]; swapped[i + 1] = slice[i]; }
    return swapped.toString('utf16le').replace(/\0+$/g, '').trim();
  }
  return slice.toString('utf16le').replace(/\0+$/g, '').trim();
}

function indexOfTerminator(buf, start, encoding) {
  if (encoding === 1 || encoding === 2) {
    for (let i = start; i + 1 < buf.length; i += 2) {
      if (buf[i] === 0 && buf[i + 1] === 0) return i;
    }
    return buf.length;
  }
  const idx = buf.indexOf(0, start);
  return idx < 0 ? buf.length : idx;
}

function detectImageMime(buf, hint = '') {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (buf.length >= 4 && buf.toString('ascii', 0, 3) === 'GIF') return 'image/gif';
  const clean = String(hint || '').toLowerCase();
  if (clean.includes('png')) return 'image/png';
  if (clean.includes('webp')) return 'image/webp';
  return 'image/jpeg';
}

function toDataUrl(buf, hint) {
  if (!buf || !buf.length || buf.length > MAX_ARTWORK_BYTES) return undefined;
  const mime = detectImageMime(buf, hint);
  return `data:${mime};base64,${buf.toString('base64')}`;
}

function parseFlacPictureBlock(buf) {
  if (buf.length < 32) return undefined;
  let pos = 4; // skip picture type
  const mimeLen = buf.readUInt32BE(pos); pos += 4;
  if (pos + mimeLen + 4 > buf.length) return undefined;
  const mime = buf.toString('ascii', pos, pos + mimeLen); pos += mimeLen;
  const descLen = buf.readUInt32BE(pos); pos += 4 + descLen + 16; // skip desc, w, h, depth, colors
  if (pos + 4 > buf.length) return undefined;
  const dataLen = buf.readUInt32BE(pos); pos += 4;
  if (dataLen <= 0 || dataLen > MAX_ARTWORK_BYTES || pos + dataLen > buf.length) return undefined;
  return toDataUrl(buf.subarray(pos, pos + dataLen), mime);
}

function applyVorbisComment(result, key, value) {
  const k = key.toUpperCase();
  if (k === 'TITLE' && !result.title) result.title = value;
  else if (k === 'ARTIST' && !result.artist) result.artist = value;
  else if (k === 'ALBUM' && !result.album) result.album = value;
  else if (k === 'REPLAYGAIN_TRACK_GAIN' && result.replayGainDb == null) {
    const db = parseGainDb(value);
    if (db != null) result.replayGainDb = db;
  } else if (k === 'R128_TRACK_GAIN' && result.replayGainDb == null) {
    const db = parseR128GainDb(value);
    if (db != null) result.replayGainDb = db;
  } else if (k === 'METADATA_BLOCK_PICTURE' && !result.artworkDataUrl) {
    try {
      const picBuf = Buffer.from(value, 'base64');
      const url = parseFlacPictureBlock(picBuf);
      if (url) result.artworkDataUrl = url;
    } catch {}
  }
}

function parseVorbisCommentBuffer(buf, result) {
  if (buf.length < 8) return;
  let pos = 0;
  const vendorLen = buf.readUInt32LE(pos); pos += 4 + vendorLen;
  if (pos + 4 > buf.length) return;
  const count = Math.min(buf.readUInt32LE(pos), 256); pos += 4;
  for (let i = 0; i < count && pos + 4 <= buf.length; i++) {
    const len = buf.readUInt32LE(pos); pos += 4;
    if (pos + len > buf.length) break;
    const text = buf.toString('utf8', pos, pos + len); pos += len;
    const eq = text.indexOf('=');
    if (eq > 0) applyVorbisComment(result, text.slice(0, eq), text.slice(eq + 1).trim());
  }
}

async function parseId3(handle, fileSize, result) {
  const header = Buffer.alloc(10);
  const {bytesRead} = await handle.read(header, 0, 10, 0);
  if (bytesRead === 10 && header.toString('ascii', 0, 3) === 'ID3') {
    const version = header[3];
    const flags = header[5];
    const tagSize = Math.min(syncsafe32(header, 6), MAX_ARTWORK_BYTES + 262144);
    const body = Buffer.alloc(tagSize);
    const readRes = await handle.read(body, 0, tagSize, 10);
    const data = body.subarray(0, readRes.bytesRead);
    let pos = 0;
    if (flags & 0x40 && data.length >= 4) {
      const extSize = version === 4 ? syncsafe32(data, 0) : data.readUInt32BE(0) + 4;
      pos += Math.max(4, extSize);
    }
    const headerLen = version === 2 ? 6 : 10;
    while (pos + headerLen <= data.length) {
      const id = data.toString('ascii', pos, pos + (version === 2 ? 3 : 4));
      if (!/^[A-Z0-9]{3,4}$/.test(id)) break;
      const frameSize = version === 2
        ? (data[pos + 3] << 16) | (data[pos + 4] << 8) | data[pos + 5]
        : (version === 4 ? syncsafe32(data, pos + 4) : data.readUInt32BE(pos + 4));
      const frameFlags = version >= 3 ? data.readUInt16BE(pos + 8) : 0;
      pos += headerLen;
      if (frameSize <= 0 || pos + frameSize > data.length) break;
      let payload = data.subarray(pos, pos + frameSize);
      pos += frameSize;
      if (version === 4 && (frameFlags & 0x0001) && payload.length >= 4) payload = payload.subarray(4);
      if (id === 'TIT2' || id === 'TT2') {
        const text = decodeId3Text(payload.subarray(1), payload[0]);
        if (text && !result.title) result.title = text;
      } else if (id === 'TPE1' || id === 'TP1') {
        const text = decodeId3Text(payload.subarray(1), payload[0]);
        if (text && !result.artist) result.artist = text;
      } else if (id === 'TALB' || id === 'TAL') {
        const text = decodeId3Text(payload.subarray(1), payload[0]);
        if (text && !result.album) result.album = text;
      } else if (id === 'TXXX' && payload.length > 2) {
        const enc = payload[0];
        const term = indexOfTerminator(payload, 1, enc);
        const step = (enc === 1 || enc === 2) ? 2 : 1;
        const desc = decodeId3Text(payload.subarray(1, term), enc).toUpperCase();
        const val = decodeId3Text(payload.subarray(Math.min(payload.length, term + step)), enc);
        if (desc === 'REPLAYGAIN_TRACK_GAIN' && result.replayGainDb == null) {
          const db = parseGainDb(val);
          if (db != null) result.replayGainDb = db;
        }
      } else if ((id === 'APIC' || id === 'PIC') && !result.artworkDataUrl && payload.length > 8) {
        const enc = payload[0];
        let p = 1;
        let mime = '';
        if (id === 'PIC') {
          mime = payload.toString('ascii', p, p + 3); p += 3;
        } else {
          const mimeEnd = payload.indexOf(0, p);
          if (mimeEnd < 0) continue;
          mime = payload.toString('ascii', p, mimeEnd); p = mimeEnd + 1;
        }
        p += 1; // picture type
        const descEnd = indexOfTerminator(payload, p, enc);
        const step = (enc === 1 || enc === 2) ? 2 : 1;
        p = Math.min(payload.length, descEnd + step);
        const url = toDataUrl(payload.subarray(p), mime);
        if (url) result.artworkDataUrl = url;
      }
    }
  }
  // ID3v1 fallback at tail of file
  if ((!result.title || !result.artist || !result.album) && fileSize >= 128) {
    const tail = Buffer.alloc(128);
    const {bytesRead: tailRead} = await handle.read(tail, 0, 128, fileSize - 128);
    if (tailRead === 128 && tail.toString('ascii', 0, 3) === 'TAG') {
      const clean = (s, e) => tail.toString('latin1', s, e).replace(/\0+$/g, '').trim();
      if (!result.title) result.title = clean(3, 33) || undefined;
      if (!result.artist) result.artist = clean(33, 63) || undefined;
      if (!result.album) result.album = clean(63, 93) || undefined;
    }
  }
}

async function parseFlac(handle, fileSize, result) {
  let pos = 4;
  for (let iter = 0; iter < 64 && pos + 4 <= fileSize; iter++) {
    const hdr = Buffer.alloc(4);
    if ((await handle.read(hdr, 0, 4, pos)).bytesRead < 4) break;
    const isLast = Boolean(hdr[0] & 0x80);
    const type = hdr[0] & 0x7f;
    const len = (hdr[1] << 16) | (hdr[2] << 8) | hdr[3];
    pos += 4;
    if (len > 0 && pos + len <= fileSize) {
      if (type === 0 && len >= 34) {
        const block = Buffer.alloc(34);
        await handle.read(block, 0, 34, pos);
        const sampleRate = (block[10] << 12) | (block[11] << 4) | (block[12] >> 4);
        const bitDepth = (((block[12] & 1) << 4) | (block[13] >> 4)) + 1;
        const totalSamples = (block[13] & 0x0f) * 4294967296 + block.readUInt32BE(14);
        if (sampleRate > 0) {
          result.sampleRate = sampleRate;
          result.bitDepth = bitDepth;
          if (totalSamples > 0) result.duration = totalSamples / sampleRate;
        }
      } else if (type === 4 && len <= 1024 * 1024) {
        const block = Buffer.alloc(len);
        await handle.read(block, 0, len, pos);
        parseVorbisCommentBuffer(block, result);
      } else if (type === 6 && !result.artworkDataUrl && len <= MAX_ARTWORK_BYTES + 1024) {
        const block = Buffer.alloc(len);
        await handle.read(block, 0, len, pos);
        const url = parseFlacPictureBlock(block);
        if (url) result.artworkDataUrl = url;
      }
    }
    pos += len;
    if (isLast) break;
  }
}

function parseMp4Ilst(buf, result) {
  let pos = 0;
  while (pos + 8 <= buf.length) {
    const size = buf.readUInt32BE(pos);
    const type = buf.toString('latin1', pos + 4, pos + 8);
    if (size < 8 || pos + size > buf.length) break;
    const item = buf.subarray(pos + 8, pos + size);
    if (type === '----') {
      let p = 0, name = '', dataVal = '';
      while (p + 8 <= item.length) {
        const s = item.readUInt32BE(p);
        const t = item.toString('ascii', p + 4, p + 8);
        if (s < 8 || p + s > item.length) break;
        if (t === 'name' && s > 12) name = item.toString('utf8', p + 12, p + s).trim().toUpperCase();
        if (t === 'data' && s > 16) dataVal = item.toString('utf8', p + 16, p + s).trim();
        p += s;
      }
      if (name === 'REPLAYGAIN_TRACK_GAIN' && result.replayGainDb == null) {
        const db = parseGainDb(dataVal);
        if (db != null) result.replayGainDb = db;
      }
    } else {
      let p = 0;
      while (p + 8 <= item.length) {
        const s = item.readUInt32BE(p);
        const t = item.toString('ascii', p + 4, p + 8);
        if (s < 8 || p + s > item.length) break;
        if (t === 'data' && s > 16) {
          const dataType = item.readUInt32BE(p + 8);
          const payload = item.subarray(p + 16, p + s);
          if (type === '\xa9nam' && !result.title) result.title = payload.toString('utf8').trim();
          else if (type === '\xa9ART' && !result.artist) result.artist = payload.toString('utf8').trim();
          else if (type === '\xa9alb' && !result.album) result.album = payload.toString('utf8').trim();
          else if (type === 'covr' && !result.artworkDataUrl) {
            const hint = dataType === 14 ? 'image/png' : 'image/jpeg';
            const url = toDataUrl(payload, hint);
            if (url) result.artworkDataUrl = url;
          }
        }
        p += s;
      }
    }
    pos += size;
  }
}

function walkMp4Moov(buf, result) {
  let pos = 0;
  while (pos + 8 <= buf.length) {
    let size = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    let hdr = 8;
    if (size === 1 && pos + 16 <= buf.length) { size = Number(buf.readBigUInt64BE(pos + 8)); hdr = 16; }
    else if (size === 0) size = buf.length - pos;
    if (size < hdr || pos + size > buf.length) break;
    const body = buf.subarray(pos + hdr, pos + size);
    if (type === 'mvhd' && body.length >= 20 && !result.duration) {
      const version = body[0];
      if (version === 1 && body.length >= 32) {
        const timescale = body.readUInt32BE(20);
        const dur = Number(body.readBigUInt64BE(24));
        if (timescale > 0 && dur > 0) result.duration = dur / timescale;
      } else if (version === 0) {
        const timescale = body.readUInt32BE(12);
        const dur = body.readUInt32BE(16);
        if (timescale > 0 && dur > 0) result.duration = dur / timescale;
      }
    } else if (type === 'udta') {
      walkMp4Moov(body, result);
    } else if (type === 'meta' && body.length > 4) {
      walkMp4Moov(body.subarray(4), result);
    } else if (type === 'ilst') {
      parseMp4Ilst(body, result);
    }
    pos += size;
  }
}

async function parseMp4(handle, fileSize, result) {
  let pos = 0;
  const hdr = Buffer.alloc(16);
  for (let iter = 0; iter < 64 && pos + 8 <= fileSize; iter++) {
    const {bytesRead} = await handle.read(hdr, 0, 16, pos);
    if (bytesRead < 8) break;
    let size = hdr.readUInt32BE(0);
    const type = hdr.toString('ascii', 4, 8);
    let hdrLen = 8;
    if (size === 1 && bytesRead >= 16) { size = Number(hdr.readBigUInt64BE(8)); hdrLen = 16; }
    else if (size === 0) size = fileSize - pos;
    if (size < hdrLen) break;
    if (type === 'moov' && size - hdrLen <= 8 * 1024 * 1024) {
      const moov = Buffer.alloc(size - hdrLen);
      await handle.read(moov, 0, moov.length, pos + hdrLen);
      walkMp4Moov(moov, result);
      break;
    }
    pos += size;
  }
}

async function parseOgg(handle, fileSize, result) {
  const readSize = Math.min(fileSize, 512 * 1024);
  const buf = Buffer.alloc(readSize);
  const {bytesRead} = await handle.read(buf, 0, readSize, 0);
  const data = buf.subarray(0, bytesRead);
  let pos = 0;
  const packets = [];
  let current = [];
  while (pos + 27 <= data.length && packets.length < 3) {
    if (data.toString('ascii', pos, pos + 4) !== 'OggS') break;
    const segCount = data[pos + 26];
    if (pos + 27 + segCount > data.length) break;
    const segs = data.subarray(pos + 27, pos + 27 + segCount);
    let bodyPos = pos + 27 + segCount;
    for (let i = 0; i < segCount; i++) {
      const len = segs[i];
      if (bodyPos + len > data.length) { bodyPos = data.length; break; }
      current.push(data.subarray(bodyPos, bodyPos + len));
      bodyPos += len;
      if (len < 255) {
        packets.push(Buffer.concat(current));
        current = [];
        if (packets.length >= 3) break;
      }
    }
    pos = bodyPos;
  }
  for (const pkt of packets) {
    if (pkt.length > 7 && pkt[0] === 0x03 && pkt.toString('ascii', 1, 7) === 'vorbis') {
      parseVorbisCommentBuffer(pkt.subarray(7), result);
    } else if (pkt.length > 8 && pkt.toString('ascii', 0, 8) === 'OpusTags') {
      parseVorbisCommentBuffer(pkt.subarray(8), result);
    } else if (pkt.length >= 16 && pkt[0] === 0x01 && pkt.toString('ascii', 1, 7) === 'vorbis') {
      result.sampleRate = pkt.readUInt32LE(12);
    } else if (pkt.length >= 19 && pkt.toString('ascii', 0, 8) === 'OpusHead') {
      result.sampleRate = 48000;
    }
  }
}

async function parseWav(handle, fileSize, result) {
  const readSize = Math.min(fileSize, 65536);
  const buf = Buffer.alloc(readSize);
  const {bytesRead} = await handle.read(buf, 0, readSize, 0);
  const data = buf.subarray(0, bytesRead);
  let pos = 12, byteRate = 0;
  while (pos + 8 <= data.length) {
    const id = data.toString('ascii', pos, pos + 4);
    const size = data.readUInt32LE(pos + 4);
    pos += 8;
    if (id === 'fmt ' && pos + 16 <= data.length) {
      result.sampleRate = data.readUInt32LE(pos + 4);
      byteRate = data.readUInt32LE(pos + 8);
      result.bitDepth = data.readUInt16LE(pos + 14);
    } else if (id === 'data' && byteRate > 0) {
      result.duration = size / byteRate;
    } else if (id === 'LIST' && pos + 4 <= data.length && data.toString('ascii', pos, pos + 4) === 'INFO') {
      let p = pos + 4;
      const end = Math.min(data.length, pos + size);
      while (p + 8 <= end) {
        const subId = data.toString('ascii', p, p + 4);
        const subLen = data.readUInt32LE(p + 4);
        p += 8;
        const val = data.toString('utf8', p, Math.min(end, p + subLen)).replace(/\0+$/g, '').trim();
        if (subId === 'INAM' && val && !result.title) result.title = val;
        if (subId === 'IART' && val && !result.artist) result.artist = val;
        if (subId === 'IPRD' && val && !result.album) result.album = val;
        p += subLen + (subLen % 2);
      }
    }
    pos += size + (size % 2);
  }
}

async function parseMetadata(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const result = {
    artist: undefined,
    album: undefined,
    title: undefined,
    duration: 0,
    audio: [],
    subtitles: [],
    chapters: [],
    hasVideo: VIDEO_EXTS.has(ext),
    replayGainDb: undefined,
    artworkDataUrl: undefined
  };
  const handle = await fs.open(filePath, 'r');
  try {
    const stat = await handle.stat();
    const magic = Buffer.alloc(12);
    const {bytesRead} = await handle.read(magic, 0, 12, 0);
    if (bytesRead >= 4) {
      const m4 = magic.toString('ascii', 0, 4);
      const m8 = magic.toString('ascii', 4, 8);
      if (m4 === 'fLaC') await parseFlac(handle, stat.size, result);
      else if (m8 === 'ftyp') await parseMp4(handle, stat.size, result);
      else if (m4 === 'OggS') await parseOgg(handle, stat.size, result);
      else if (m4 === 'RIFF' && magic.toString('ascii', 8, 12) === 'WAVE') await parseWav(handle, stat.size, result);
      else await parseId3(handle, stat.size, result);
    }
  } finally {
    await handle.close();
  }
  if (result.sampleRate || result.bitDepth) {
    result.audio = [{index:0, name:'0', ...(result.sampleRate ? {sampleRate:result.sampleRate} : {}), ...(result.bitDepth ? {bitDepth:result.bitDepth} : {})}];
  }
  return result;
}

module.exports = {parseMetadata, parseGainDb, parseR128GainDb};
