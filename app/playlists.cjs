const path = require('node:path');

function matchPlaylist(entries,catalog,platform = process.platform) {
  const windows = platform === 'win32';
  const paths = windows ? path.win32 : path.posix;
  const normalize = value => {
    const normalized = paths.normalize(value).replace(/\\/g,'/');
    return windows ? normalized.toLowerCase() : normalized;
  };
  const ids = [];
  let ambiguous = 0, missing = 0;
  for (const raw of entries.slice(0,2000)) {
    if (typeof raw !== 'string' || raw.length > 4096) { missing++; continue; }
    let entry = raw.trim();
    if (!entry || entry.startsWith('#')) continue;
    if (entry.startsWith('file:')) {
      try {
        const url = new URL(entry);
        entry = decodeURIComponent(url.pathname);
        if (windows) entry = url.hostname && url.hostname !== 'localhost' ? '//'+url.hostname+entry : entry.replace(/^\/([a-z]:)/i,'$1');
        else if (url.hostname && url.hostname !== 'localhost') { missing++; continue; }
      } catch { missing++; continue; }
    }
    let matches;
    if (/^https?:\/\//i.test(entry)) {
      matches = catalog.filter(item => item.url === entry || (item.youtube && entry === 'https://www.youtube.com/watch?v='+item.youtube));
    } else {
      const normalized = normalize(entry);
      matches = catalog.filter(item => item.path && normalize(item.path) === normalized);
      // An absolute path is authoritative. Never substitute another folder's file.
      if (!matches.length && !paths.isAbsolute(entry)) {
        matches = catalog.filter(item => item.path && normalize(item.path).endsWith('/'+normalized));
        if (!matches.length && !/[\\/]/.test(entry)) {
          matches = catalog.filter(item => !item.url && !item.youtube && normalize(item.name) === normalized);
        }
      }
    }
    if (matches.length === 1) ids.push(matches[0].id);
    else if (matches.length > 1) ambiguous++;
    else missing++;
  }
  return {ids,ambiguous,missing};
}
function playlistText(ids,catalog,metadata = {}) {
  const items = new Map(catalog.map(item => [item.id,item]));
  const lines = ['#EXTM3U'];
  for (const id of ids.slice(0,2000)) {
    const item = items.get(id);
    if (!item) continue;
    const source = item.path || item.url || (item.youtube && 'https://www.youtube.com/watch?v='+item.youtube);
    if (!source || /[\r\n]/.test(source)) continue;
    const title = String(metadata[id]?.title || item.name).replace(/[\r\n]/g,' ');
    const duration = Number(metadata[id]?.duration);
    lines.push(`#EXTINF:${Number.isFinite(duration) && duration >= 0 ? Math.round(duration) : -1},${title}`,source);
  }
  return lines.join('\n')+'\n';
}
module.exports = {matchPlaylist,playlistText};
