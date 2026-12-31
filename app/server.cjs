const http = require('node:http');
const https = require('node:https');
const fs = require('node:fs');
const { pipeline } = require('node:stream');
const { randomBytes, randomInt } = require('node:crypto');
const path = require('node:path');
const OnigiriSound = require('./sound-settings.js');
const dlnaLib = require('./dlna.cjs');
const smbLib = require('./smb.cjs');
const { parseMetadata } = require('./metadata-parser.cjs');
const types = {
  mp4:'video/mp4', m4v:'video/mp4', mov:'video/quicktime', webm:'video/webm', ogv:'video/ogg',
  mp3:'audio/mpeg', wav:'audio/wav', ogg:'audio/ogg', opus:'audio/ogg', flac:'audio/flac',
  avi:'video/x-msvideo', wmv:'video/x-ms-wmv', ts:'video/mp2t', mpg:'video/mpeg', mpeg:'video/mpeg',
  m4a:'audio/mp4', aac:'audio/aac', mkv:'video/x-matroska', vtt:'text/vtt'
};
function range(value, size) {
  if (!value) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(value);
  if (!match || !size || (!match[1] && !Number(match[2]))) return false;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  return start <= end && start < size ? [start, end] : false;
}
async function serveMedia(req, res, file) {
  let handle, stat;
  try {
    handle = await fs.promises.open(file, fs.constants.O_RDONLY | (fs.constants.O_NONBLOCK || 0));
    stat = await handle.stat();
    if (!stat.isFile()) throw Error();
  } catch {
    await handle?.close();
    return res.writeHead(404).end();
  }
  if (res.destroyed || res.writableEnded) return handle.close();
  const selection = range(req.headers.range, stat.size);
  if (selection === false) {
    await handle.close();
    return res.writeHead(416, {'Content-Range':`bytes */${stat.size}`}).end();
  }
  const [start, end] = selection || [0, stat.size - 1];
  res.setHeader('Content-Type', types[path.extname(file).slice(1).toLowerCase()] || 'application/octet-stream');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Length', end - start + 1);
  if (selection) res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
  res.writeHead(selection ? 206 : 200);
  if (req.method === 'HEAD' || !stat.size) {
    await handle.close();
    return res.end();
  }
  pipeline(handle.createReadStream({start, end}), res, () => {});
}
async function proxyDlnaMedia(req, res, targetUrl, fallbackMime = '', fallbackExt = '') {
  if (!(await dlnaLib.isAllowedDlnaUrl(targetUrl))) {
    return res.writeHead(403).end();
  }
  const parsed = new URL(targetUrl);
  const client = parsed.protocol === 'https:' ? https : http;
  const forwardHeaders = {};
  if (req.headers.range) forwardHeaders.range = req.headers.range;

  const sendUpstream = method => new Promise((resolve, reject) => {
    const upReq = client.request(parsed, { method, headers: forwardHeaders, timeout: 15000 }, upRes => {
      resolve({ upReq, upRes });
    });
    upReq.on('timeout', () => upReq.destroy(new Error('DLNA stream timeout')));
    upReq.on('error', reject);
    res.once('close', () => upReq.destroy());
    upReq.end();
  });

  try {
    let { upRes } = await sendUpstream(req.method === 'HEAD' ? 'HEAD' : 'GET');
    if (req.method === 'HEAD' && [405, 501].includes(upRes.statusCode)) {
      upRes.resume();
      ({ upRes } = await sendUpstream('GET'));
    }
    if (res.destroyed || res.writableEnded) {
      upRes.destroy();
      return;
    }
    const headers = {
      'Content-Type': upRes.headers['content-type'] || fallbackMime || types[String(fallbackExt || '').toLowerCase()] || 'application/octet-stream',
      'Accept-Ranges': upRes.headers['accept-ranges'] || 'bytes'
    };
    if (upRes.headers['content-length']) headers['Content-Length'] = upRes.headers['content-length'];
    if (upRes.headers['content-range']) headers['Content-Range'] = upRes.headers['content-range'];
    res.writeHead(upRes.statusCode || 200, headers);
    if (req.method === 'HEAD') {
      upRes.destroy();
      return res.end();
    }
    pipeline(upRes, res, () => {});
  } catch {
    if (!res.headersSent) res.writeHead(502).end();
    else if (!res.destroyed) res.destroy();
  }
}
function deviceLabel(ua = '') {
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' :
    /Macintosh|Mac OS X/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : '';
  const browser = /Edg\//.test(ua) ? 'Edge' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /FxiOS|Firefox\//.test(ua) ? 'Firefox' :
    /Safari\//.test(ua) ? 'Safari' : '';
  return [os,browser].filter(Boolean).join(' · ') || 'Browser';
}
async function readJsonBody(req, maxBytes = 512) {
  if (req.headers['content-type']?.split(';')[0].toLowerCase() !== 'application/json' ||
      !/^\d{1,6}$/.test(req.headers['content-length'] || '') || Number(req.headers['content-length']) > maxBytes) {
    req.resume();
    return null;
  }
  try {
    const chunks = [];
    let total = 0;
    for await (const chunk of req) {
      total += chunk.length;
      if (total > maxBytes) { req.destroy(); return null; }
      chunks.push(chunk);
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return null;
  }
}
async function startServer({address, files, shared, state, control:dispatchControl, converter, tls, protocol = 'http', sessionMinutes = 120, codeMinutes = 10, now = Date.now, conversion = () => false, lanModes = () => ({video:true,music:true,relax:true,meditation:true,workout:true}), shareItem = id => files.get(id), onDlnaAdd, onSmbConnect, onSmbAdd}) {
  const desktopKey = randomBytes(32).toString('hex');
  const local = address === '127.0.0.1';
  if (!['http','https'].includes(protocol)) throw Error('Invalid LAN protocol.');
  if (local) protocol = 'http';
  const secure = protocol === 'https';
  if (secure && (!tls?.key || !tls?.cert)) throw Error('HTTPS sharing requires a TLS certificate.');
  const minutes = (value,fallback) => Number.isFinite(Number(value)) ? Math.min(1440,Math.max(1,Number(value))) : fallback;
  sessionMinutes = minutes(sessionMinutes,120);
  codeMinutes = minutes(codeMinutes,10);
  let code = String(randomInt(0, 1000000)).padStart(6, '0');
  let codeExpiresAt = now()+codeMinutes*60000;
  const cookieName = 'onigiri_'+randomBytes(8).toString('hex');
  const cookiePattern = new RegExp('(?:^|;\\s*)'+cookieName+'=([a-f0-9]{48})(?:;|$)');
  const browserLaunches = new Map();
  const sessions = new Map();
  const sockets = new Set();
  const streamedBy = new Map(), sseClients = new Set();
  let syncSeq = 0;
  let lastHostSnap = { id: '', time: 0, at: 0, speed: 1, playing: false };
  let attempts = 0;
  let attemptWindow = now();
  const allowed = (token,id) => shared().has(id) && sessions.has(token) &&
    (sessions.get(token).sharedIds === null || sessions.get(token).sharedIds.includes(id));
  const expire = () => {
    for (const [token,device] of sessions) if (device.expiresAt !== null && device.expiresAt <= now()) revoke(token);
  };
  const buildSyncState = (targetSession, forMirror = false, seq = syncSeq) => {
    const control = Boolean(sessions.get(targetSession)?.control);
    if (!control && !forMirror) return { control };
    const host = state() || {};
    const ts = now();
    const ageMs = host.updatedAt ? Math.max(0, ts - host.updatedAt) : 0;
    const mirrorMeta = forMirror ? { seq, ageMs } : {};
    const visible = allowed(targetSession, host.currentId);
    if (!control) {
      return {
        control: false,
        mirrorOnly: true,
        ...mirrorMeta,
        currentId: visible ? (host.currentId || null) : null,
        title: visible ? (host.title || '') : '',
        time: visible ? (host.time || 0) : 0,
        duration: visible ? (host.duration || 0) : 0,
        playing: visible ? Boolean(host.playing) : false,
        speed: visible ? (host.speed ?? 1) : 1,
        external: visible ? Boolean(host.external) : false,
        purpose: host.purpose || 'video'
      };
    }
    if (sessions.get(targetSession)?.sharedIds === null) return { ...host, control, ...mirrorMeta };
    const queue = (host.queue || []).filter(item => allowed(targetSession, item.id));
    const lists = (host.lists || []).filter(list => list.ids?.length && list.ids.every(id => allowed(targetSession, id)));
    return {
      ...(visible ? host : { title: '', time: 0, duration: 0, playing: false, external: true, index: host.index, repeat: host.repeat }),
      queue,
      lists,
      control,
      ...mirrorMeta
    };
  };
  const server = (secure ? https : http).createServer({headersTimeout:10000,requestTimeout:30000,...(secure && {key:tls.key,cert:tls.cert,minVersion:'TLSv1.2'})},async (req, res) => {
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'self'; media-src 'self'; frame-src https://www.youtube-nocookie.com; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'none'");
    const send = (status, body) => res.writeHead(status, {'Content-Type':'application/json'}).end(JSON.stringify(body));
    if (req.headers.host !== `${address}:${server.address()?.port}`) return send(403, {});
    let url;
    try { url = new URL(req.url, 'http://localhost'); } catch { return send(400,{}); }
    const session = req.headers.cookie?.match(cookiePattern)?.[1];
    expire();
    const approved = () => sessions.has(session);
    const control = command => {
      // Recheck after asynchronous body reads: expiry/revocation can happen
      // while an authenticated request is still uploading its JSON body.
      expire();
      const device = sessions.get(session);
      if (!device?.control) return false;
      if (device.sharedIds !== null) {
        const host = state();
        if (command.action === 'gearProfile') return false;
        if (command.action === 'selectTrack') {
          if (!allowed(session,host.queue?.find(item => item.index === command.value)?.id)) return false;
        } else if (command.action === 'selectList') {
          const list = host.lists?.find(item => item.index === command.value);
          if (!list?.ids?.length || !list.ids.every(id => allowed(session,id))) return false;
        } else if (command.action === 'addAllToQueue') {
          if (!device.sharedIds?.length) return false;
        } else if (command.action === 'shuffleQueue') {
          if (!host.queue?.length || !host.queue.every(item => allowed(session,item.id))) return false;
        } else if (!allowed(session,host.currentId)) return false;
      }
      dispatchControl(command);
      return true;
    };
    async function media(item, id, desktop = false) {
      const localPath = item?.path || '';
      const dlnaUrl = item?.dlna?.url || '';
      if (!localPath && !dlnaUrl) return send(404,{});
      if (!desktop) {
        streamedBy.set(res,{session,id});
        res.once('close', () => streamedBy.delete(res));
      }
      const useConversion = url.searchParams.get('converted') === '1';
      if (!useConversion) {
        if (dlnaUrl) return proxyDlnaMedia(req, res, dlnaUrl, item.dlna.mime, item.dlna.ext);
        return serveMedia(req,res,localPath);
      }
      if (!converter || !conversion()) return send(503,{});
      const audio = url.searchParams.get('audio');
      if (audio !== null && !/^\d{1,4}$/.test(audio)) return send(400,{});
      const abort = new AbortController();
      res.once('close', () => abort.abort());
      let output;
      try { output = await converter.prepare(dlnaUrl || localPath,audio === null ? null : Number(audio),abort.signal); }
      catch (error) {
        if (!res.destroyed) send(error.status || 422,{conversion:false});
        return;
      }
      expire();
      if (!res.destroyed && (desktop || allowed(session,id))) return serveMedia(req,res,output);
    }
    if (req.method === 'POST') {
      if (req.headers.origin !== `${protocol}://${req.headers.host}`) return send(403, {});
      if (url.pathname === (local ? '/connect' : '/pair')) {
        if (!local) {
          if (now() - attemptWindow > 60000) { attempts = 0; attemptWindow = now(); }
          if (++attempts > 20) return send(429,{});
        }
        const body = await readJsonBody(req);
        if (local) {
          const expires = browserLaunches.get(body?.token);
          if (!browserLaunches.delete(body?.token) || expires <= Date.now()) return send(403,{});
        } else if (codeExpiresAt <= now() || body?.code !== code) return send(403,{});
        if (approved()) return send(200,{});
        if (sessions.size >= 32) {
          if (!local) return send(429,{});
          revoke(sessions.keys().next().value);
        }
        const token = randomBytes(24).toString('hex');
        sessions.set(token, {id:randomBytes(8).toString('hex'), name:deviceLabel(req.headers['user-agent']), control:local,
          createdAt:now(),expiresAt:local ? null : now()+sessionMinutes*60000,sharedIds:null,revision:0});
        res.setHeader('Set-Cookie', `${cookieName}=${token}; HttpOnly; SameSite=Strict; Path=/${secure ? '; Secure' : ''}`);
        return send(200, {});
      }
      if (url.pathname === '/control' && sessions.get(session)?.control) {
        const action = url.searchParams.get('action');
        const value = Number(url.searchParams.get('value'));
        const restricted = sessions.get(session).sharedIds !== null;
        if (restricted && action === 'gearProfile') return send(403,{});
        if (restricted) {
          const host = state();
          if (action === 'selectTrack') {
            const item = host.queue?.find(item => item.index === value);
            if (!item || !allowed(session,item.id)) return send(403,{});
          } else if (action === 'selectList') {
            const list = host.lists?.find(list => list.index === value);
            if (!list?.ids?.length || !list.ids.every(id => allowed(session,id))) return send(403,{});
          } else if (action === 'shuffleQueue') {
            if (!host.queue?.length || !host.queue.every(item => allowed(session,item.id))) return send(403,{});
          } else if (action === 'addAllToQueue') {
            if (!sessions.get(session)?.sharedIds?.length) return send(403,{});
          } else if (action === 'next' || action === 'previous') {
            const queue = host.queue?.filter(item => allowed(session,item.id)) || [];
            const target = action === 'next' ? queue.find(item => item.index > host.index) : queue.findLast(item => item.index < host.index);
            if (!target) return send(403,{});
            if (!control({action:'selectTrack',value:target.index})) return send(403,{});
            return send(200,{});
          } else if (!allowed(session,host.currentId)) return send(403,{});
        }
        if (['toggle','stop','previous','next','seek','volume','speed'].includes(action) && Number.isFinite(value)) {
          if (action === 'speed' && (value < .25 || value > 3)) return send(403,{});
          if (!control({action,value})) return send(403,{});
          return send(200,{});
        }
        if (action === 'subtitle') {
          const body = await readJsonBody(req, 512);
          if (typeof body?.enabled === 'boolean') {
            if (!control({action,value:{enabled:body.enabled}})) return send(403,{});
            return send(200,{});
          }
        }
        if (['selectTrack','selectList'].includes(action) && Number.isInteger(value) && value >= 0 && value < 10000) {
          if (!control({action,value})) return send(403,{});
          return send(200,{});
        }
        if (action === 'tuning') {
          if (req.headers['content-type']?.includes('application/json')) {
            const body = await readJsonBody(req, 1024);
            if (body && typeof body === 'object') {
              const payload = {};
              if (body.preset !== undefined) payload.preset = String(body.preset).slice(0,24);
              if (Number.isFinite(Number(body.hz))) payload.hz = Math.max(400,Math.min(466,Number(body.hz)));
              if (Number.isFinite(Number(body.sourceHz))) payload.sourceHz = Math.max(400,Math.min(466,Number(body.sourceHz)));
              if (Number.isFinite(Number(body.semitones))) payload.semitones = Math.max(-12,Math.min(12,Math.round(Number(body.semitones))));
              if (Object.keys(payload).length) {
                if (!control({action,value:payload})) return send(403,{});
                return send(200,{});
              }
            }
          } else if (url.searchParams.has('value') && Number.isFinite(value) && value >= -200 && value <= 200) {
            if (!control({action,value})) return send(403,{});
            return send(200,{});
          }
        }
        if (action === 'ambience') {
          const body = await readJsonBody(req, 512);
          const volume = Number(body?.volume);
          if (['off','rain','fire','wind','ocean','brown','pink','forest','stream','fan','white'].includes(body?.mode) && Number.isFinite(volume)) {
            if (!control({action,value:{mode:body.mode,volume:Math.min(1,Math.max(0,volume))}})) return send(403,{});
            return send(200,{});
          }
        }
        if (action === 'sleep') {
          const body = await readJsonBody(req, 512);
          if (body?.minutes === undefined && typeof body?.finishTrack === 'boolean') {
            if (!control({action,value:{finishTrack:body.finishTrack}})) return send(403,{});
            return send(200,{});
          }
          const minutes = Number(body?.minutes);
          if (Number.isFinite(minutes) && (minutes === 0 || (minutes >= 0.1 && minutes <= 720))) {
            if (!control({action,value:{minutes,finishTrack:Boolean(body?.finishTrack)}})) return send(403,{});
            return send(200,{});
          }
        }
        if (action === 'meditation') {
          if (lanModes().meditation === false) return send(403,{});
          const body = await readJsonBody(req, 512);
          if (['start','pause','end','extend'].includes(body?.command)) {
            if (!control({action,value:{command:body.command}})) return send(403,{});
            return send(200,{});
          }
        }
        if (action === 'workout') {
          if (lanModes().workout === false) return send(403,{});
          const body = await readJsonBody(req, 512);
          if (['start','pause','skip','end'].includes(body?.command)) {
            if (!control({action,value:{command:body.command}})) return send(403,{});
            return send(200,{});
          }
        }
        if (action === 'purpose') {
          const body = await readJsonBody(req, 512);
          const p = body?.purpose;
          const modes = lanModes();
          if (['video','music','relax','meditation','workout'].includes(p)) {
            if (modes[p] === false) return send(403,{});
            if (!control({action,value:p})) return send(403,{});
            return send(200,{});
          }
        }
        if (action === 'repeat') {
          const body = await readJsonBody(req, 512);
          if (['off','one','all'].includes(body?.repeat)) {
            if (!control({action,value:body.repeat})) return send(403,{});
            return send(200,{});
          }
        }
        if (action === 'shuffleQueue') {
          if (!control({action,value:0})) return send(403,{});
          return send(200,{});
        }
        if (action === 'addAllToQueue') {
          const sharedIds = sessions.get(session)?.sharedIds;
          const ids = sharedIds ? [...sharedIds] : null;
          if (!control({action,value:ids})) return send(403,{});
          return send(200,{});
        }
        if (action === 'sound') {
          const body = await readJsonBody(req, 32768);
          if (body?.sound && typeof body.sound === 'object' && !Array.isArray(body.sound)) {
            if (!control({action,value:OnigiriSound.settings(body.sound)})) return send(403,{});
            return send(200,{});
          }
        }
        if (action === 'gearProfile') {
          const body = await readJsonBody(req, 32768);
          const op = body?.op;
          const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 60) : '';
          if ((op === 'save' || op === 'delete') && name && !['__proto__','constructor','prototype'].includes(name)) {
            const sound = op === 'save' && body?.sound && typeof body.sound === 'object' && !Array.isArray(body.sound) ? OnigiriSound.settings(body.sound) : null;
            if (op === 'save' && !sound) return send(403,{});
            if (!control({action,value:{op, name, sound}})) return send(403,{});
            return send(200,{});
          }
        }
      }
      if (url.pathname === '/dlna/browse' && sessions.get(session)?.control) {
        const body = await readJsonBody(req, 2048);
        if (!body?.controlUrl) return send(400,{error:'Missing controlUrl'});
        try {
          const result = await dlnaLib.browse({controlUrl:String(body.controlUrl),objectId:String(body.objectId ?? '0')});
          return send(200,result);
        } catch (error) {
          return send(400,{error:error.message});
        }
      }
      if (url.pathname === '/dlna/add' && sessions.get(session)?.control && onDlnaAdd) {
        const body = await readJsonBody(req, 65536);
        if (!Array.isArray(body?.items) || !body.items.length) return send(400,{error:'No items'});
        try {
          const added = await onDlnaAdd({items:body.items,serverName:String(body.serverName || ''),shareToLan:body.shareToLan !== false});
          return send(200,{added});
        } catch (error) {
          return send(400,{error:error.message});
        }
      }
      if (url.pathname === '/smb/connect' && sessions.get(session)?.control && onSmbConnect) {
        const body = await readJsonBody(req, 4096);
        if (!body?.target) return send(400,{error:'Missing target'});
        try {
          const result = await onSmbConnect({
            target:String(body.target),
            username:String(body.username || ''),
            password:String(body.password || ''),
            watch:Boolean(body.watch),
            shareToLan:body.shareToLan !== false,
            browseOnly:Boolean(body.browseOnly)
          });
          return send(200,result);
        } catch (error) {
          return send(400,{error:error.message});
        }
      }
      if (url.pathname === '/smb/browse' && sessions.get(session)?.control) {
        const body = await readJsonBody(req, 4096);
        if (!body?.rootPath) return send(400,{error:'Missing rootPath'});
        try {
          const result = await smbLib.browseSmbDirectory({
            rootPath:String(body.rootPath),
            dirPath:String(body.dirPath || ''),
            extensions:Object.keys(types).filter(ext => ext !== 'vtt')
          });
          return send(200,result);
        } catch (error) {
          return send(400,{error:error.message});
        }
      }
      if (url.pathname === '/smb/add' && sessions.get(session)?.control && onSmbAdd) {
        const body = await readJsonBody(req, 65536);
        try {
          const result = await onSmbAdd({
            paths:Array.isArray(body?.paths) ? body.paths.map(String) : [],
            folderPath:String(body?.folderPath || ''),
            rootPath:String(body?.rootPath || ''),
            watch:Boolean(body?.watch),
            shareToLan:body?.shareToLan !== false
          });
          return send(200,result);
        } catch (error) {
          return send(400,{error:error.message});
        }
      }
      return send(403, {});
    }
    if (!['GET','HEAD'].includes(req.method)) return send(405, {});
    const page = {'/':'browser.html','/icon.png':'icon.png','/browser.js':'browser.js','/style.css':'style.css','/dsp-core.js':'dsp-core.js','/dsp.js':'dsp.js','/audio-engine.js':'audio-engine.js','/brainwave-engine.js':'brainwave-engine.js','/ramping-scheduler.js':'ramping-scheduler.js','/visualizer-engine.js':'visualizer-engine.js','/workout-guide.js':'workout-guide.js','/locales.js':'locales.js','/sound-settings.js':'sound-settings.js','/sound-controls.js':'sound-controls.js','/browser-controls.js':'browser-controls.js','/vendor/signalsmith-stretch.wasm':'vendor/signalsmith-stretch.wasm'};
    if (Object.hasOwn(page,url.pathname)) {
      const file = page[url.pathname];
      // YouTube embeds need an origin Referer; other routes keep the no-referrer policy.
      if (file === 'browser.html') res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
      const mime = file.endsWith('.wasm') ? 'application/wasm' : file.endsWith('.png') ? 'image/png' : file.endsWith('.js') ? 'text/javascript; charset=utf-8' : file.endsWith('.css') ? 'text/css; charset=utf-8' : 'text/html; charset=utf-8';
      res.writeHead(200, {'Content-Type':mime,'Cache-Control':'no-store'});
      return res.end(req.method === 'HEAD' ? undefined : await fs.promises.readFile(path.join(__dirname,file)).catch(() => ''));
    }
    if (local && /^\/youtube\/[\w-]{11}$/.test(url.pathname)) {
      const embed = 'https://www.youtube-nocookie.com/embed/'+url.pathname.slice(9)+'?autoplay='+Number(url.searchParams.get('autoplay') === '1');
      res.setHeader('Content-Security-Policy',"default-src 'none'; frame-src https://www.youtube-nocookie.com; style-src 'unsafe-inline'");
      res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
      return res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(
        '<!doctype html><meta charset="utf-8"><title>YouTube</title><iframe title="YouTube" allowfullscreen allow="autoplay; encrypted-media; picture-in-picture" '+
        'style="position:fixed;inset:0;width:100%;height:100%;border:0" src="'+embed+'"></iframe>');
    }
    if (url.pathname.startsWith('/desktop/') && local && url.searchParams.get('key') === desktopKey) {
      res.setHeader('Access-Control-Allow-Origin', 'null');
      const id = url.pathname.slice(9);
      return media(files.get(id),id,true);
    }
    if (!approved()) return send(401,{});
    res.setHeader('X-Onigiri-Library-Revision',String(sessions.get(session).revision));
    if (url.pathname === '/library') return send(200, [...shared()].filter(id => allowed(session,id)).flatMap(id => {
      const item = shareItem(id);
      if (!item) return [];
      const sourceType = item.dlna ? 'dlna' : (smbLib.isNetworkUncPath(item.path) ? 'smb' : '');
      const folder = item.dlna ? (item.dlna.serverName || 'DLNA') : (sourceType === 'smb' ? (item.importRoot ? path.basename(item.importRoot) : path.basename(path.dirname(item.path || ''))) : '');
      return [{id,name:item.name,...(sourceType ? {sourceType,folder} : {}),...(item.youtube ? {youtube:item.youtube,embeddable:item.embeddable} : {})}];
    }));
    if (url.pathname === '/dlna/servers') {
      if (!sessions.get(session)?.control) return send(403,{});
      try {
        const servers = await dlnaLib.discover();
        return send(200,{servers});
      } catch (error) {
        return send(500,{error:error.message});
      }
    }
    if (url.pathname === '/smb/mounts') {
      if (!sessions.get(session)?.control) return send(403,{});
      try {
        const mounts = await smbLib.listMountedSmb();
        return send(200,{mounts});
      } catch (error) {
        return send(500,{error:error.message});
      }
    }
    if (url.pathname === '/capabilities') return send(200,{conversion:conversion(),lanModes:lanModes(),control:Boolean(sessions.get(session)?.control)});
    if (url.pathname === '/events') {
      if (sseClients.size >= 32) {
        const oldest = sseClients.values().next().value;
        sseClients.delete(oldest);
        oldest?.res?.destroy();
      }
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        'Connection': 'keep-alive'
      });
      const client = { session, res, lastSentAt: 0, lastSig: '' };
      sseClients.add(client);
      const initial = buildSyncState(session, true);
      res.write(`event: state\ndata: ${JSON.stringify(initial)}\n\n`);
      res.once('close', () => sseClients.delete(client));
      req.once('close', () => sseClients.delete(client));
      return;
    }
    if (url.pathname === '/state') {
      res.setHeader('X-Onigiri-Library-Revision',String(sessions.get(session).revision));
      return send(200, buildSyncState(session, url.searchParams.get('mirror') === '1'));
    }
    if (url.pathname.startsWith('/media/')) {
      const id = url.pathname.slice(7);
      return allowed(session,id) ? media(files.get(id),id) : send(404,{});
    }
    if (url.pathname.startsWith('/artwork/')) {
      const id = url.pathname.slice(9);
      const item = files.get(id);
      if (!allowed(session, id) || !item?.path) return send(404, {});
      try {
        const meta = await parseMetadata(item.path);
        const match = /^data:(image\/[a-z0-9+.-]+);base64,(.+)$/i.exec(meta?.artworkDataUrl || '');
        if (!match) return send(404, {});
        const buf = Buffer.from(match[2], 'base64');
        res.writeHead(200, { 'Content-Type': match[1], 'Content-Length': buf.length, 'Cache-Control': 'private, max-age=3600' });
        return res.end(req.method === 'HEAD' ? undefined : buf);
      } catch {
        return send(404, {});
      }
    }
    if (url.pathname.startsWith('/subtitles/')) {
      const id = url.pathname.slice(11);
      if (!allowed(session,id) || !files.has(id)) return send(404,{});
      const tracks = files.get(id).subtitles || [];
      const index = url.searchParams.get('track');
      if (index === null) return send(200,tracks.map(track => track.name));
      const track = tracks[Number(index)];
      if (!track) return send(404,{});
      const time = seconds => {
        const ms = Math.max(0,Math.round(seconds*1000));
        return [Math.floor(ms/3600000),Math.floor(ms/60000)%60,Math.floor(ms/1000)%60]
          .map(part => String(part).padStart(2,'0')).join(':') + '.' + String(ms%1000).padStart(3,'0');
      };
      const vtt = track.cues.map(cue => time(cue.startTime)+' --> '+time(cue.endTime)+'\n'+
        cue.text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\n{2,}/g,'\n')).join('\n\n');
      return res.writeHead(200,{'Content-Type':'text/vtt; charset=utf-8'}).end('WEBVTT\n\n'+vtt+'\n');
    }
    return send(404,{});
  });
  server.on('connection', socket => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
  });
  await new Promise((resolve,reject) => {
    server.once('error',reject);
    server.listen(0,address,resolve);
  });
  const url = `${protocol}://${address}:${server.address().port}`;
  function revoke(token) {
    sessions.delete(token);
    for (const [response,stream] of streamedBy) if (stream.session === token) response.destroy();
    for (const client of sseClients) if (client.session === token) { sseClients.delete(client); client.res.destroy(); }
  }
  const expiryTimer = setInterval(expire,1000);
  expiryTimer.unref();
  const heartbeatTimer = setInterval(() => {
    for (const client of sseClients) {
      if (client.res.destroyed || !sessions.has(client.session)) {
        sseClients.delete(client);
        continue;
      }
      client.res.write(': ping\n\n');
    }
  }, 25000);
  heartbeatTimer.unref();
  return {
    url, desktopKey, get code() { return code; },
    info:() => ({code,codeExpiresAt,sessionMinutes,codeMinutes}),
    setPolicy(policy) {
      sessionMinutes = minutes(policy.sessionMinutes ?? 120,120);
      const lifetime = minutes(policy.codeMinutes ?? 10,10);
      if (lifetime !== codeMinutes) { codeMinutes = lifetime; codeExpiresAt = now()+codeMinutes*60000; }
    },
    rotateCode() {
      const previous = code;
      do { code = String(randomInt(0,1000000)).padStart(6,'0'); } while (code === previous);
      codeExpiresAt = now()+codeMinutes*60000;
      // Keep the rate limit: repeated rotation must not enable brute force.
      return this.info();
    },
    browserUrl() {
      if (!local) return url;
      const now = Date.now();
      for (const [token,expiry] of browserLaunches) if (expiry <= now) browserLaunches.delete(token);
      if (browserLaunches.size >= 32) browserLaunches.delete(browserLaunches.keys().next().value);
      const token = randomBytes(24).toString('hex');
      browserLaunches.set(token,now+120000);
      return url+'/#connect='+token;
    },
    devices:() => { expire(); return [...sessions.values()].map(device => ({...device,sharedIds:device.sharedIds === null ? null : [...device.sharedIds]})); },
    configureDevice(id,patch) {
      expire();
      for (const [token,device] of sessions) {
        if (device.id !== id) continue;
        if (Object.hasOwn(patch,'minutes') && (!Number.isFinite(patch.minutes) || patch.minutes < 1 || patch.minutes > 1440)) throw Error('Invalid connection lifetime.');
        if (Object.hasOwn(patch,'sharedIds')) {
          if (patch.sharedIds !== null && (!Array.isArray(patch.sharedIds) || patch.sharedIds.length > 2000 || patch.sharedIds.some(id => typeof id !== 'string'))) throw Error('Invalid device share scope.');
          device.sharedIds = patch.sharedIds === null ? null : [...new Set(patch.sharedIds.filter(id => shared().has(id)))];
        }
        if (Object.hasOwn(patch,'minutes')) {
          device.expiresAt = now()+patch.minutes*60000;
        }
        device.revision++;
        for (const [response,stream] of streamedBy) if (stream.session === token && !allowed(token,stream.id)) response.destroy();
        return true;
      }
      return false;
    },
    permission(id, allowed) {
      for (const [token, device] of sessions) {
        if (device.id !== id) continue;
        if (allowed === null) revoke(token);
        else device.control = Boolean(allowed);
      }
    },
    refreshShares() {
      expire();
      for (const device of sessions.values()) device.revision++;
      for (const [response,stream] of streamedBy) if (!allowed(stream.session,stream.id)) response.destroy();
    },
    notifyState() {
      expire();
      const ts = now();
      const host = state() || {};
      const seq = ++syncSeq;
      const expectedPrev = lastHostSnap.id === (host.currentId || '') && lastHostSnap.at > 0
        ? lastHostSnap.time + (lastHostSnap.playing ? Math.max(0, (ts - lastHostSnap.at) / 1000) * lastHostSnap.speed : 0)
        : (host.time || 0);
      const timeJumped = Math.abs((host.time || 0) - expectedPrev) > 0.9;
      lastHostSnap = {
        id: host.currentId || '',
        time: host.time || 0,
        at: ts,
        speed: host.speed ?? 1,
        playing: Boolean(host.playing)
      };
      const sig = JSON.stringify([
        host.currentId || '',
        Boolean(host.playing),
        host.speed ?? 1,
        host.purpose || '',
        host.meditation?.active,
        host.meditation?.paused,
        host.meditation?.phase,
        host.workout?.active,
        host.workout?.paused,
        host.workout?.phase,
        host.workout?.exercise
      ]);
      for (const client of sseClients) {
        if (client.res.destroyed || !sessions.has(client.session)) {
          sseClients.delete(client);
          continue;
        }
        if (!timeJumped && client.lastSig === sig && ts - client.lastSentAt < 1500) continue;
        client.lastSig = sig;
        client.lastSentAt = ts;
        const payload = buildSyncState(client.session, true, seq);
        if (timeJumped) payload.seeked = true;
        client.res.write(`event: state\ndata: ${JSON.stringify(payload)}\n\n`);
      }
    },
    close() {
      clearInterval(expiryTimer);
      clearInterval(heartbeatTimer);
      for (const client of sseClients) client.res.destroy();
      sseClients.clear();
      sessions.clear();
      browserLaunches.clear();
      server.close();
      for (const socket of sockets) socket.destroy();
    }
  };
}
module.exports = {startServer, range, types};
