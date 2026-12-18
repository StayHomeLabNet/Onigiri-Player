const http = require('node:http');
const dns = require('node:dns');
const net = require('node:net');
const {randomBytes,createHash} = require('node:crypto');

const youtubeId = /^[\w-]{11}$/;
const apiRoot = 'https://www.googleapis.com/youtube/v3/';
const reportedErrors = new Set(['quotaExceeded','dailyLimitExceeded','rateLimitExceeded','keyInvalid','accessNotConfigured',
  'forbidden','videoNotFound','playlistNotFound','access_denied','invalid_grant','invalid_client']);
async function json(url, init = {}, timeout = 20000) {
  const response = await fetch(url,{...init,redirect:'error',signal:AbortSignal.timeout(timeout)});
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const reason = body?.error?.errors?.[0]?.reason || body?.error;
    throw Error(`HTTP ${response.status}${reportedErrors.has(reason) ? ' · '+reason : ''}`);
  }
  return response.json();
}
function youtubeRequest(resource, query, {key,token,body} = {}) {
  const url = new URL(resource,apiRoot);
  url.search = new URLSearchParams(query);
  return json(url,{
    method:body ? 'POST' : 'GET',
    headers:{...(key ? {'x-goog-api-key':key} : {}),...(token ? {Authorization:'Bearer '+token} : {}),...(body ? {'Content-Type':'application/json'} : {})},
    body:body ? JSON.stringify(body) : undefined
  });
}
function duration(value) {
  const parts = /^P(?:(\d+)D)?T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(value);
  return parts ? Number(parts[1] || 0)*86400 + Number(parts[2] || 0)*3600 + Number(parts[3] || 0)*60 + Number(parts[4] || 0) : 0;
}
async function searchVideos(query, key, region = '', exclude = '') {
  if (!key) throw Error('Add a YouTube Data API key in Settings.');
  const found = await youtubeRequest('search',{
    part:'snippet',type:'video',maxResults:'16',q:query.slice(0,200),...(region ? {regionCode:region} : {})
  },{key});
  const ids = [...new Set((found.items || []).map(item => item.id?.videoId).filter(id => youtubeId.test(id) && id !== exclude))];
  if (!ids.length) return [];
  const videos = await youtubeRequest('videos',{part:'snippet,contentDetails,status,statistics',id:ids.join(',')},{key});
  const items = videos.items.map(item => {
    const block = item.contentDetails?.regionRestriction;
    const available = !region || (!block?.blocked?.includes(region) && (!block?.allowed || block.allowed.includes(region)));
    const tags = (item.snippet?.tags || []).join(' ');
    const label = item.snippet.channelTitle;
    return {
      id:'yt-'+item.id,youtube:item.id,name:item.snippet.title,channel:label,
      duration:duration(item.contentDetails?.duration),embeddable:item.status?.embeddable === true,available,
      publishedAt:item.snippet?.publishedAt,views:Number(item.statistics?.viewCount) || undefined,
      category:/\b(?:ending|ED)\b|エンディング/i.test(item.snippet.title) ? 'ED' :
        /\b(?:opening|OP)\b|オープニング/i.test(item.snippet.title) ? 'OP' : '',
      officialHint:/official|公式|VEVO| - Topic/i.test(label+' '+tags)
    };
  });
  return items.sort((a,b) => Number(b.available)-Number(a.available) || Number(b.embeddable)-Number(a.embeddable) ||
    Number(b.officialHint)-Number(a.officialHint));
}
function beginAuthorization(client, openExternal) {
  const verifier = randomBytes(48).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const state = randomBytes(24).toString('hex');
  return new Promise((resolve,reject) => {
    let redirect, timeout;
    const finish = (error,value) => {
      clearTimeout(timeout);
      server.close();
      if (error) reject(error); else resolve(value);
    };
    const server = http.createServer((req,res) => {
      let url;
      try { url = new URL(req.url,'http://localhost'); } catch { return res.writeHead(400).end(); }
      if (req.headers.host !== new URL(redirect).host || url.pathname !== '/oauth' || url.searchParams.get('state') !== state) {
        return res.writeHead(404).end();
      }
      const code = url.searchParams.get('code');
      res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'});
      res.end(code ? 'Return to Onigiri Player. · Onigiri Playerに戻ってください。' : 'Authorization declined. · 認証が取り消されました。');
      if (!code) return finish(Error('Google authorization was declined.'));
      finish(null,{code,verifier,redirect});
    });
    server.once('error',finish);
    server.listen(0,'127.0.0.1',() => {
      redirect = 'http://127.0.0.1:'+server.address().port+'/oauth';
      const auth = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      auth.search = new URLSearchParams({client_id:client.client_id,redirect_uri:redirect,response_type:'code',
        scope:'https://www.googleapis.com/auth/youtube.force-ssl',access_type:'offline',prompt:'consent',
        state,code_challenge_method:'S256',code_challenge:challenge});
      timeout = setTimeout(() => finish(Error('Google authorization timed out.')),180000);
      Promise.resolve(openExternal(auth.href)).catch(finish);
    });
  });
}
function exchange(client, params) {
  return json('https://oauth2.googleapis.com/token',{
    method:'POST',body:new URLSearchParams({client_id:client.client_id,client_secret:client.client_secret || '',...params})
  });
}
function createYouTube({read,write,openExternal}) {
  let authorization, exporting;
  async function authorize() {
    const credentials = await read();
    if (!credentials.client) throw Error('Import a Google Desktop OAuth client JSON file in Settings.');
    const {code,verifier,redirect} = await beginAuthorization(credentials.client,openExternal);
    const response = await exchange(credentials.client,{code,code_verifier:verifier,redirect_uri:redirect,grant_type:'authorization_code'});
    if (!response.refresh_token) throw Error('Google did not return a refresh token.');
    await write({refresh:response.refresh_token});
    return true;
  }
  async function exportList({id,title,ids}, checkpoint) {
    const {client,refresh} = await read();
    if (!client || !refresh) throw Error('Connect Google in Settings first.');
    const {access_token:token} = await exchange(client,{refresh_token:refresh,grant_type:'refresh_token'});
    const marker = 'Onigiri Player export '+id;
    const request = (resource,query,body) => youtubeRequest(resource,query,{token,body});
    async function list(resource, query) {
      const items = [];
      let pageToken;
      do {
        const page = await request(resource,{...query,maxResults:'50',...(pageToken ? {pageToken} : {})});
        items.push(...page.items);
        pageToken = page.nextPageToken;
      } while (pageToken);
      return items;
    }
    let playlistId = checkpoint();
    if (!playlistId) {
      const existing = await list('playlists',{mine:'true',part:'snippet'});
      playlistId = existing.find(item => item.snippet.description === marker)?.id;
      if (!playlistId) {
        const created = await request('playlists',{part:'snippet,status'},{
          snippet:{title,description:marker},status:{privacyStatus:'private'}
        });
        playlistId = created.id;
      }
      await checkpoint(playlistId);
    }
    const existing = new Set((await list('playlistItems',{playlistId,part:'contentDetails'})).map(item => item.contentDetails.videoId));
    for (const videoId of new Set(ids)) {
      if (existing.has(videoId)) continue;
      await request('playlistItems',{part:'snippet'},{snippet:{playlistId,resourceId:{kind:'youtube#video',videoId}}});
    }
    return playlistId;
  }
  return {
    authorize:() => authorization ??= authorize().finally(() => { authorization = undefined; }),
    exportList:async (...args) => {
      if (exporting) throw Error('Another YouTube export is already running.');
      exporting = exportList(...args);
      try { return await exporting; } finally { exporting = undefined; }
    }
  };
}
function isPrivateIp(ip) {
  if (!ip) return true;
  const lower = ip.toLowerCase();
  if (lower.startsWith('::ffff:')) return isPrivateIp(lower.slice(7));
  if (net.isIPv4(lower)) {
    const [a,b] = lower.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224;
  }
  if (net.isIPv6(lower)) {
    return lower === '::' || lower === '::1' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80:');
  }
  return true;
}
async function assertPublicHost(hostname, lookup = dns.promises.lookup) {
  const host = String(hostname || '').toLowerCase().replace(/^\[|\]$/g,'');
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal') || !host.includes('.')) {
    throw Error('Unsupported host.');
  }
  if (net.isIP(host)) {
    if (isPrivateIp(host)) throw Error('Private host is not allowed.');
    return;
  }
  const records = await lookup(host,{all:true}).catch(() => []);
  if (!records.length || records.some(entry => isPrivateIp(entry.address))) throw Error('Private host is not allowed.');
}
function extractHtmlRedirect(html, baseUrl) {
  const meta = /<meta[^>]+http-equiv\s*=\s*["']?refresh["']?[^>]+content\s*=\s*["'][^"']*url\s*=\s*([^"'\s>]+)/i.exec(html) ||
    /<meta[^>]+content\s*=\s*["'][^"']*url\s*=\s*([^"'\s>]+)[^>]+http-equiv\s*=\s*["']?refresh["']?/i.exec(html);
  const jsLoc = /(?:location\.replace|window\.location(?:\.href)?\s*=)\s*\(?\s*["'](https?:\/\/[^"']+)["']/i.exec(html);
  const target = (meta?.[1] || jsLoc?.[1] || '').replace(/&amp;/g,'&');
  if (!target) return null;
  try { return new URL(target,baseUrl).href; } catch { return null; }
}
async function resolveShortUrl(rawUrl, {fetchImpl = fetch, lookup = dns.promises.lookup, maxHops = 8, timeout = 8000} = {}) {
  let current = new URL(String(rawUrl || '').trim());
  if (!['http:','https:'].includes(current.protocol) || current.username || current.password) throw Error('Invalid URL.');
  const deadline = Date.now() + timeout;
  for (let hop = 0; hop < maxHops; hop++) {
    await assertPublicHost(current.hostname,lookup);
    const remaining = Math.max(1000,deadline - Date.now());
    let response = await fetchImpl(current.href,{
      method:'HEAD',redirect:'manual',
      headers:{'User-Agent':'Mozilla/5.0'},
      signal:AbortSignal.timeout(remaining)
    });
    if ([403,405,501].includes(response.status) || response.status === 200) {
      response.body?.cancel?.().catch(() => {});
      if (response.status !== 200 || /text\/html/i.test(response.headers.get('content-type') || '')) {
        response = await fetchImpl(current.href,{
          method:'GET',redirect:'manual',
          headers:{'User-Agent':'Mozilla/5.0'},
          signal:AbortSignal.timeout(Math.max(1000,deadline - Date.now()))
        });
      }
    }
    const location = response.headers.get('location');
    if (response.status >= 300 && response.status < 400 && location) {
      response.body?.cancel?.().catch(() => {});
      const next = new URL(location,current);
      if (!['http:','https:'].includes(next.protocol) || next.username || next.password) throw Error('Invalid redirect URL.');
      current = next;
      continue;
    }
    if (response.status === 200 && /text\/html/i.test(response.headers.get('content-type') || '')) {
      const text = (await response.text().catch(() => '')).slice(0,16384);
      const htmlTarget = extractHtmlRedirect(text,current);
      if (htmlTarget && htmlTarget !== current.href) {
        const next = new URL(htmlTarget);
        if (!['http:','https:'].includes(next.protocol) || next.username || next.password) throw Error('Invalid redirect URL.');
        current = next;
        continue;
      }
    } else {
      response.body?.cancel?.().catch(() => {});
    }
    break;
  }
  return current.href;
}
module.exports = {searchVideos,createYouTube,youtubeId,resolveShortUrl,isPrivateIp};
