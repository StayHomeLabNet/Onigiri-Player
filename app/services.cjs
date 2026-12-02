const http = require('node:http');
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
module.exports = {searchVideos,createYouTube,youtubeId};
