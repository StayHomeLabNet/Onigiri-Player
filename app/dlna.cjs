const dgram = require('node:dgram');
const http = require('node:http');
const https = require('node:https');
const net = require('node:net');
const dns = require('node:dns').promises;

const SSDP_ADDR = '239.255.255.250';
const SSDP_PORT = 1900;
const CONTENT_DIR_URN = 'urn:schemas-upnp-org:service:ContentDirectory:1';
const MEDIA_SERVER_URN = 'urn:schemas-upnp-org:device:MediaServer:1';

const MIME_TO_EXT = {
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm',
  'video/ogg': 'ogv',
  'video/x-msvideo': 'avi',
  'video/x-ms-wmv': 'wmv',
  'video/mp2t': 'ts',
  'video/mpeg': 'mpg',
  'video/x-matroska': 'mkv',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/mp4': 'm4a',
  'audio/aac': 'aac',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/wave': 'wav',
  'audio/ogg': 'ogg',
  'audio/opus': 'opus',
  'audio/flac': 'flac',
  'audio/x-flac': 'flac'
};

function isPrivateOrLanIp(ip) {
  if (!ip) return false;
  const v4 = ip.startsWith('::ffff:') ? ip.slice(7) : ip;
  if (net.isIPv4(v4)) {
    const parts = v4.split('.').map(Number);
    if (parts[0] === 169 && parts[1] === 254 && parts[2] === 169 && parts[3] === 254) return false;
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    return lower === '::1' || lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd');
  }
  return false;
}

async function isAllowedDlnaUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || ''));
  } catch {
    return false;
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) return false;
  const host = parsed.hostname.replace(/^\[|\]$/g, '');
  if (!host) return false;
  if (net.isIP(host)) return isPrivateOrLanIp(host);
  if (host === 'localhost' || host.endsWith('.local') || !host.includes('.')) {
    try {
      const resolved = await dns.lookup(host);
      return isPrivateOrLanIp(resolved.address);
    } catch {
      return host === 'localhost' || host.endsWith('.local');
    }
  }
  try {
    const resolved = await dns.lookup(host);
    return isPrivateOrLanIp(resolved.address);
  } catch {
    return false;
  }
}

function decodeXml(str) {
  if (!str) return '';
  return String(str)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function tagText(xml, tagName) {
  const re = new RegExp(`<(?:[\\w-]+:)?${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/(?:[\\w-]+:)?${tagName}>`, 'i');
  const m = re.exec(xml);
  return m ? decodeXml(m[1]).trim() : '';
}

function parseAttrs(attrText) {
  const attrs = {};
  const re = /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m;
  while ((m = re.exec(attrText || '')) !== null) {
    attrs[m[1]] = decodeXml(m[2] ?? m[3] ?? '');
  }
  return attrs;
}

function inferExtension(url, mime, mediaClass) {
  if (mime && MIME_TO_EXT[mime.toLowerCase()]) return MIME_TO_EXT[mime.toLowerCase()];
  try {
    const pathname = new URL(url).pathname;
    const ext = pathname.split('.').pop()?.toLowerCase();
    if (ext && /^[a-z0-9]{2,5}$/.test(ext) && ext !== pathname.toLowerCase()) return ext;
  } catch {}
  if (mediaClass && mediaClass.includes('audioItem')) return 'mp3';
  if (mediaClass && mediaClass.includes('videoItem')) return 'mp4';
  return '';
}

function parseDeviceDescription(xml, locationUrl) {
  const baseStr = tagText(xml, 'URLBase') || locationUrl;
  let base;
  try { base = new URL(baseStr); } catch { return null; }

  const friendlyName = tagText(xml, 'friendlyName') || base.hostname;
  const udn = tagText(xml, 'UDN') || locationUrl;
  const manufacturer = tagText(xml, 'manufacturer');
  const modelName = tagText(xml, 'modelName');

  const serviceRe = /<service(?:\s[^>]*)?>([\s\S]*?)<\/service>/gi;
  let controlUrl = '';
  let m;
  while ((m = serviceRe.exec(xml)) !== null) {
    const block = m[1];
    const st = tagText(block, 'serviceType');
    if (st === CONTENT_DIR_URN || st.startsWith('urn:schemas-upnp-org:service:ContentDirectory:')) {
      const rawControl = tagText(block, 'controlURL');
      if (rawControl) {
        try {
          controlUrl = new URL(rawControl, base).href;
          break;
        } catch {}
      }
    }
  }
  if (!controlUrl) return null;
  return { id: udn, name: friendlyName, manufacturer, modelName, location: locationUrl, controlUrl };
}

function parseDidlLite(didlXml) {
  const containers = [];
  const items = [];

  const containerRe = /<container\b([^>]*)>([\s\S]*?)<\/container>/gi;
  let m;
  while ((m = containerRe.exec(didlXml)) !== null) {
    const attrs = parseAttrs(m[1]);
    const body = m[2];
    const title = tagText(body, 'title') || attrs.id || 'Folder';
    containers.push({
      kind: 'container',
      id: attrs.id || '',
      parentId: attrs.parentID || '',
      title,
      childCount: attrs.childCount !== undefined ? Number(attrs.childCount) : null
    });
  }

  const itemRe = /<item\b([^>]*)>([\s\S]*?)<\/item>/gi;
  while ((m = itemRe.exec(didlXml)) !== null) {
    const attrs = parseAttrs(m[1]);
    const body = m[2];
    const title = tagText(body, 'title') || attrs.id || 'Media';
    const mediaClass = tagText(body, 'class');
    const album = tagText(body, 'album');
    const artist = tagText(body, 'artist') || tagText(body, 'creator');
    const artUrl = tagText(body, 'albumArtURI');

    const resources = [];
    const resRe = /<res\b([^>]*)>([\s\S]*?)<\/res>/gi;
    let rm;
    while ((rm = resRe.exec(body)) !== null) {
      const rAttrs = parseAttrs(rm[1]);
      const url = decodeXml(rm[2]).trim();
      if (!/^https?:\/\//i.test(url)) continue;
      const protocolInfo = rAttrs.protocolInfo || '';
      const protoParts = protocolInfo.split(':');
      const mime = (protoParts[2] || '').split(';')[0].trim().toLowerCase();
      resources.push({
        url,
        protocolInfo,
        mime,
        size: rAttrs.size ? Number(rAttrs.size) : null,
        duration: rAttrs.duration || ''
      });
    }
    if (!resources.length) continue;

    // Prefer HTTP resources with audio/video MIME types over thumbnails or non-media resources
    const chosen = resources.find(r => r.mime.startsWith('video/') || r.mime.startsWith('audio/'))
      || resources.find(r => !r.mime.startsWith('image/'))
      || resources[0];
    if (chosen.mime.startsWith('image/') && !mediaClass.includes('audioItem') && !mediaClass.includes('videoItem')) continue;

    const ext = inferExtension(chosen.url, chosen.mime, mediaClass);
    const mediaType = chosen.mime.startsWith('video/') || mediaClass.includes('videoItem') ? 'video' : 'audio';

    items.push({
      kind: 'item',
      id: attrs.id || '',
      parentId: attrs.parentID || '',
      title,
      album,
      artist,
      mediaClass,
      mediaType,
      url: chosen.url,
      mime: chosen.mime,
      ext,
      size: chosen.size,
      duration: chosen.duration,
      artUrl: /^https?:\/\//i.test(artUrl) ? artUrl : ''
    });
  }

  return { containers, items };
}

function httpRequest(targetUrl, { method = 'GET', headers = {}, body = null, timeoutMs = 5000 } = {}) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(targetUrl);
    const client = parsed.protocol === 'https:' ? https : http;
    const req = client.request(parsed, { method, headers, timeout: timeoutMs }, res => {
      const chunks = [];
      let total = 0;
      const maxBytes = 4 * 1024 * 1024;
      res.on('data', chunk => {
        total += chunk.length;
        if (total > maxBytes) {
          req.destroy(new Error('DLNA response too large'));
          return;
        }
        chunks.push(chunk);
      });
      res.on('end', () => {
        resolve({ status: res.statusCode || 0, headers: res.headers, body: Buffer.concat(chunks).toString('utf8') });
      });
    });
    req.on('timeout', () => req.destroy(new Error('DLNA request timed out')));
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

async function discover({ timeoutMs = 2200 } = {}) {
  const locations = new Set();
  await new Promise(resolve => {
    const socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    let closed = false;
    const finish = () => {
      if (closed) return;
      closed = true;
      try { socket.close(); } catch {}
      resolve();
    };
    socket.on('error', finish);
    socket.on('message', msg => {
      const text = msg.toString('utf8');
      const m = /^location:\s*(\S+)/im.exec(text);
      if (m) locations.add(m[1].trim());
    });
    socket.bind(0, () => {
      const sendSearch = st => {
        const packet = Buffer.from(
          `M-SEARCH * HTTP/1.1\r\nHOST: ${SSDP_ADDR}:${SSDP_PORT}\r\nMAN: "ssdp:discover"\r\nMX: 2\r\nST: ${st}\r\n\r\n`,
          'utf8'
        );
        socket.send(packet, 0, packet.length, SSDP_PORT, SSDP_ADDR, () => {});
      };
      sendSearch(CONTENT_DIR_URN);
      sendSearch(MEDIA_SERVER_URN);
      setTimeout(finish, timeoutMs).unref();
    });
  });

  const servers = [];
  const seenIds = new Set();
  await Promise.all([...locations].map(async location => {
    if (!(await isAllowedDlnaUrl(location))) return;
    try {
      const res = await httpRequest(location, { timeoutMs: 3000 });
      if (res.status < 200 || res.status >= 300) return;
      const server = parseDeviceDescription(res.body, location);
      if (!server || !(await isAllowedDlnaUrl(server.controlUrl))) return;
      if (seenIds.has(server.id)) return;
      seenIds.add(server.id);
      servers.push(server);
    } catch {}
  }));

  return servers.sort((a, b) => a.name.localeCompare(b.name));
}

async function browse({ controlUrl, objectId = '0', startIndex = 0, count = 200 } = {}) {
  if (!(await isAllowedDlnaUrl(controlUrl))) {
    throw new Error('Disallowed DLNA control URL');
  }
  const soap = `<?xml version="1.0" encoding="utf-8"?>
<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/">
  <s:Body>
    <u:Browse xmlns:u="${CONTENT_DIR_URN}">
      <ObjectID>${escapeXml(objectId)}</ObjectID>
      <BrowseFlag>BrowseDirectChildren</BrowseFlag>
      <Filter>*</Filter>
      <StartingIndex>${Math.max(0, Math.floor(Number(startIndex) || 0))}</StartingIndex>
      <RequestedCount>${Math.max(1, Math.min(1000, Math.floor(Number(count) || 200)))}</RequestedCount>
      <SortCriteria></SortCriteria>
    </u:Browse>
  </s:Body>
</s:Envelope>`;

  const res = await httpRequest(controlUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/xml; charset="utf-8"',
      'SOAPAction': `"${CONTENT_DIR_URN}#Browse"`,
      'Content-Length': Buffer.byteLength(soap, 'utf8')
    },
    body: soap,
    timeoutMs: 8000
  });
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`DLNA Browse failed (HTTP ${res.status})`);
  }
  const resultXml = tagText(res.body, 'Result');
  const parsed = parseDidlLite(resultXml);
  const totalMatches = Number(tagText(res.body, 'TotalMatches')) || (parsed.containers.length + parsed.items.length);
  const numberReturned = Number(tagText(res.body, 'NumberReturned')) || (parsed.containers.length + parsed.items.length);
  return { ...parsed, totalMatches, numberReturned };
}

module.exports = {
  discover,
  browse,
  parseDeviceDescription,
  parseDidlLite,
  isAllowedDlnaUrl,
  isPrivateOrLanIp,
  inferExtension,
  MIME_TO_EXT
};
