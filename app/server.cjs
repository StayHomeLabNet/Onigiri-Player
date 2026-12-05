const http = require('node:http');
const fs = require('node:fs');
const { pipeline } = require('node:stream');
const { randomBytes, randomInt } = require('node:crypto');
const path = require('node:path');
const OnigiriSound = require('./sound-settings.js');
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
function deviceLabel(ua = '') {
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' :
    /Macintosh|Mac OS X/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : '';
  const browser = /Edg\//.test(ua) ? 'Edge' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /FxiOS|Firefox\//.test(ua) ? 'Firefox' :
    /Safari\//.test(ua) ? 'Safari' : '';
  return [os,browser].filter(Boolean).join(' · ') || 'Browser';
}
async function readJsonBody(req, maxBytes = 512) {
  if (req.headers['content-type']?.split(';')[0].toLowerCase() !== 'application/json' ||
      !/^\d{1,4}$/.test(req.headers['content-length'] || '') || Number(req.headers['content-length']) > maxBytes) {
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
async function startServer({address, files, shared, state, control, converter, conversion = () => false, shareItem = id => files.get(id)}) {
  const desktopKey = randomBytes(32).toString('hex');
  const local = address === '127.0.0.1';
  const code = String(randomInt(0, 1000000)).padStart(6, '0');
  const cookieName = 'onigiri_'+randomBytes(8).toString('hex');
  const cookiePattern = new RegExp('(?:^|;\\s*)'+cookieName+'=([a-f0-9]{48})(?:;|$)');
  const browserLaunches = new Map();
  const sessions = new Map();
  const sockets = new Set();
  const streamedBy = new Map();
  let attempts = 0;
  let attemptWindow = Date.now();
  const server = http.createServer({headersTimeout:10000,requestTimeout:30000},async (req, res) => {
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'self'; media-src 'self'; frame-src https://www.youtube-nocookie.com; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'none'");
    const send = (status, body) => res.writeHead(status, {'Content-Type':'application/json'}).end(JSON.stringify(body));
    if (req.headers.host !== `${address}:${server.address()?.port}`) return send(403, {});
    let url;
    try { url = new URL(req.url, 'http://localhost'); } catch { return send(400,{}); }
    const session = req.headers.cookie?.match(cookiePattern)?.[1];
    const approved = () => sessions.has(session);
    async function media(item, id, desktop = false) {
      if (!item?.path) return send(404,{});
      if (!desktop) {
        streamedBy.set(res,{session,id});
        res.once('close', () => streamedBy.delete(res));
      }
      const useConversion = url.searchParams.get('converted') === '1';
      if (!useConversion) return serveMedia(req,res,item.path);
      if (!converter || !conversion()) return send(503,{});
      const audio = url.searchParams.get('audio');
      if (audio !== null && !/^\d{1,4}$/.test(audio)) return send(400,{});
      const abort = new AbortController();
      res.once('close', () => abort.abort());
      let output;
      try { output = await converter.prepare(item.path,audio === null ? null : Number(audio),abort.signal); }
      catch (error) {
        if (!res.destroyed) send(error.status || 422,{conversion:false});
        return;
      }
      if (!res.destroyed && (desktop || (approved() && shared().has(id)))) return serveMedia(req,res,output);
    }
    if (req.method === 'POST') {
      if (req.headers.origin !== `http://${req.headers.host}`) return send(403, {});
      if (url.pathname === (local ? '/connect' : '/pair')) {
        if (!local) {
          if (Date.now() - attemptWindow > 60000) { attempts = 0; attemptWindow = Date.now(); }
          if (++attempts > 20) return send(429,{});
        }
        const body = await readJsonBody(req);
        if (local) {
          const expires = browserLaunches.get(body?.token);
          if (!browserLaunches.delete(body?.token) || expires <= Date.now()) return send(403,{});
        } else if (body?.code !== code) return send(403,{});
        if (approved()) return send(200,{});
        if (sessions.size >= 32) {
          if (!local) return send(429,{});
          revoke(sessions.keys().next().value);
        }
        const token = randomBytes(24).toString('hex');
        sessions.set(token, {id:randomBytes(8).toString('hex'), name:deviceLabel(req.headers['user-agent']), control:local});
        res.setHeader('Set-Cookie', `${cookieName}=${token}; HttpOnly; SameSite=Strict; Path=/`);
        return send(200, {});
      }
      if (url.pathname === '/control' && sessions.get(session)?.control) {
        const action = url.searchParams.get('action');
        const value = Number(url.searchParams.get('value'));
        if (['toggle','stop','previous','next','seek','volume','speed'].includes(action) && Number.isFinite(value)) {
          if (action === 'speed' && (value < .25 || value > 3)) return send(403,{});
          control({action,value});
          return send(200,{});
        }
        if (action === 'subtitle') {
          const body = await readJsonBody(req, 512);
          if (typeof body?.enabled === 'boolean') {
            control({action,value:{enabled:body.enabled}});
            return send(200,{});
          }
        }
        if (['selectTrack','selectList'].includes(action) && Number.isInteger(value) && value >= 0 && value < 10000) {
          control({action,value});
          return send(200,{});
        }
        if (action === 'tuning' && Number.isFinite(value) && value >= -100 && value <= 100) {
          control({action,value});
          return send(200,{});
        }
        if (action === 'ambience') {
          const body = await readJsonBody(req, 512);
          const volume = Number(body?.volume);
          if (['off','rain','fire','wind','ocean','brown','pink','forest','stream','fan','white'].includes(body?.mode) && Number.isFinite(volume)) {
            control({action,value:{mode:body.mode,volume:Math.min(1,Math.max(0,volume))}});
            return send(200,{});
          }
        }
        if (action === 'sleep') {
          const body = await readJsonBody(req, 512);
          const minutes = Number(body?.minutes);
          if (Number.isFinite(minutes) && (minutes === 0 || (minutes >= 0.1 && minutes <= 720))) {
            control({action,value:{minutes,finishTrack:Boolean(body?.finishTrack)}});
            return send(200,{});
          }
        }
        if (action === 'meditation') {
          const body = await readJsonBody(req, 512);
          if (['start','pause','end','extend'].includes(body?.command)) {
            control({action,value:{command:body.command}});
            return send(200,{});
          }
        }
        if (action === 'sound') {
          const body = await readJsonBody(req, 2048);
          if (body?.sound && typeof body.sound === 'object' && !Array.isArray(body.sound)) {
            control({action,value:OnigiriSound.settings(body.sound)});
            return send(200,{});
          }
        }
      }
      return send(403, {});
    }
    if (!['GET','HEAD'].includes(req.method)) return send(405, {});
    const page = {'/':'browser.html','/browser.js':'browser.js','/style.css':'style.css','/dsp-core.js':'dsp-core.js','/dsp.js':'dsp.js','/audio-engine.js':'audio-engine.js','/locales.js':'locales.js','/sound-settings.js':'sound-settings.js','/sound-controls.js':'sound-controls.js'};
    if (Object.hasOwn(page,url.pathname)) {
      const file = page[url.pathname];
      // YouTube embeds need an origin Referer; other routes keep the no-referrer policy.
      if (file === 'browser.html') res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
      const mime = file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : 'text/html';
      res.writeHead(200, {'Content-Type':`${mime}; charset=utf-8`,'Cache-Control':'no-store'});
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
    if (url.pathname === '/library') return send(200, [...shared()].flatMap(id => {
      const item = shareItem(id);
      return item ? [{id,name:item.name,...(item.youtube ? {youtube:item.youtube,embeddable:item.embeddable} : {})}] : [];
    }));
    if (url.pathname === '/capabilities') return send(200,{conversion:conversion()});
    if (url.pathname === '/state') {
      const control = Boolean(sessions.get(session)?.control);
      return send(200,control ? {...state(),control} : {control});
    }
    if (url.pathname.startsWith('/media/')) {
      const id = url.pathname.slice(7);
      return shared().has(id) ? media(files.get(id),id) : send(404,{});
    }
    if (url.pathname.startsWith('/subtitles/')) {
      const id = url.pathname.slice(11);
      if (!shared().has(id) || !files.has(id)) return send(404,{});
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
  const url = `http://${address}:${server.address().port}`;
  function revoke(token) {
    sessions.delete(token);
    for (const [response,stream] of streamedBy) if (stream.session === token) response.destroy();
  }
  return {
    url, desktopKey, code,
    browserUrl() {
      if (!local) return url;
      const now = Date.now();
      for (const [token,expiry] of browserLaunches) if (expiry <= now) browserLaunches.delete(token);
      if (browserLaunches.size >= 32) browserLaunches.delete(browserLaunches.keys().next().value);
      const token = randomBytes(24).toString('hex');
      browserLaunches.set(token,now+120000);
      return url+'/#connect='+token;
    },
    devices:() => [...sessions.values()],
    permission(id, allowed) {
      for (const [token, device] of sessions) {
        if (device.id !== id) continue;
        if (allowed === null) revoke(token);
        else device.control = Boolean(allowed);
      }
    },
    refreshShares() {
      for (const [response,stream] of streamedBy) if (!shared().has(stream.id)) response.destroy();
    },
    close() {
      sessions.clear();
      browserLaunches.clear();
      server.close();
      for (const socket of sockets) socket.destroy();
    }
  };
}
module.exports = {startServer, range, types};
