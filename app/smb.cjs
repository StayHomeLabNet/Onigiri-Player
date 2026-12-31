const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');

const exec = promisify(execFile);

function hasControlOrTraversal(str) {
  if (/[\r\n\0]/.test(str)) return true;
  return str.split(/[\\/]/).some(seg => seg === '..');
}

function isNetworkUncPath(filePath) {
  return typeof filePath === 'string' && (/^\\\\[^\\]+\\[^\\]+/.test(filePath) || /^\/\/[^/]+\/[^/]+/.test(filePath));
}

function parseSmbTarget(rawInput) {
  const raw = String(rawInput || '').trim();
  if (!raw || hasControlOrTraversal(raw)) {
    throw new Error('Invalid SMB path or URL.');
  }

  // UNC path: \\host\share\subpath or //host/share/subpath
  if (raw.startsWith('\\\\') || raw.startsWith('//')) {
    const normalized = raw.replace(/\\/g, '/').replace(/^\/+/, '');
    const parts = normalized.split('/').filter(Boolean);
    if (parts.length < 2) throw new Error('SMB path must include both host and share name.');
    const [host, share, ...rest] = parts;
    if (!host || !share) throw new Error('Invalid SMB host or share.');
    const subpath = rest.join('/');
    return {
      host,
      share,
      subpath,
      username: '',
      password: '',
      smbUrl: `smb://${host}/${encodeURIComponent(share)}`,
      uncRoot: `\\\\${host}\\${share}`,
      uncPath: subpath ? `\\\\${host}\\${share}\\${rest.join('\\')}` : `\\\\${host}\\${share}`
    };
  }

  // smb://[user[:pass]@]host[:port]/share[/subpath]
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error('Enter smb://host/share or \\\\host\\share.');
  }
  if (parsed.protocol !== 'smb:') {
    throw new Error('Only smb:// URLs or \\\\host\\share UNC paths are supported.');
  }
  const host = parsed.hostname;
  const segments = parsed.pathname.split('/').filter(Boolean).map(s => {
    try { return decodeURIComponent(s); } catch { return s; }
  });
  if (!host || segments.length < 1 || segments.some(s => s === '..' || /[\r\n\0]/.test(s))) {
    throw new Error('SMB URL must include host and share name.');
  }
  const [share, ...rest] = segments;
  const subpath = rest.join('/');
  const portSuffix = parsed.port ? `:${parsed.port}` : '';
  return {
    host,
    share,
    subpath,
    username: parsed.username ? decodeURIComponent(parsed.username) : '',
    password: parsed.password ? decodeURIComponent(parsed.password) : '',
    smbUrl: `smb://${host}${portSuffix}/${encodeURIComponent(share)}`,
    uncRoot: `\\\\${host}\\${share}`,
    uncPath: subpath ? `\\\\${host}\\${share}\\${rest.join('\\')}` : `\\\\${host}\\${share}`
  };
}

function parseMacMounts(stdout) {
  const entries = [];
  for (const line of String(stdout || '').split(/\r?\n/)) {
    // Format: //user@host/share on /Volumes/share (smbfs, nodev, nosuid, mounted by user)
    const m = /^(\/\/[^\s]+) on (.+?) \(([^)]+)\)$/.exec(line.trim());
    if (!m) continue;
    const [, source, mountPoint, flags] = m;
    if (!flags.split(',').some(f => f.trim() === 'smbfs')) continue;
    const cleaned = source.replace(/^\/\/(?:[^@]+@)?/, '');
    const slashIdx = cleaned.indexOf('/');
    if (slashIdx <= 0) continue;
    const host = cleaned.slice(0, slashIdx);
    const share = decodeURIComponent(cleaned.slice(slashIdx + 1));
    entries.push({ host, share, mountPoint, source });
  }
  return entries;
}

function escapeAppleScriptString(str) {
  return String(str ?? '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function sanitizeError(error, password) {
  let msg = String(error?.message || error || 'SMB connection failed');
  if (password) {
    msg = msg.split(password).join('***');
  }
  return new Error(msg);
}

async function listMountedSmb({ platform = process.platform, run = exec, fsImpl = fs } = {}) {
  if (platform === 'darwin') {
    try {
      const { stdout } = await run('mount', [], { timeout: 5000 });
      return parseMacMounts(stdout);
    } catch {
      return [];
    }
  }
  if (platform === 'linux') {
    const uid = typeof process.getuid === 'function' ? process.getuid() : 1000;
    const gvfsDir = `/run/user/${uid}/gvfs`;
    try {
      const entries = await fsImpl.readdir(gvfsDir, { withFileTypes: true });
      const list = [];
      for (const entry of entries) {
        if (!entry.isDirectory()) continue;
        const m = /^smb-share:server=([^,]+),share=(.+)$/.exec(entry.name);
        if (m) list.push({ host: m[1], share: m[2], mountPoint: path.join(gvfsDir, entry.name) });
      }
      return list;
    } catch {
      return [];
    }
  }
  return [];
}

async function connectSmb({ target, username = '', password = '', platform = process.platform, run = exec, fsImpl = fs } = {}) {
  const parsed = parseSmbTarget(target);
  const user = String(username || parsed.username || '').trim();
  const pass = String(password || parsed.password || '');

  try {
    if (platform === 'win32') {
      if (user) {
        const netArgs = ['use', parsed.uncRoot];
        if (pass) netArgs.push(pass);
        netArgs.push(`/user:${user}`, '/persistent:no');
        await run('net', netArgs, { windowsHide: true, timeout: 15000 });
      }
      const stat = await fsImpl.stat(parsed.uncPath).catch(() => null);
      if (!stat || !stat.isDirectory()) {
        throw new Error(`Could not access ${parsed.uncPath}`);
      }
      return {
        mountPath: parsed.uncPath,
        label: `${parsed.host}/${parsed.share}${parsed.subpath ? '/' + parsed.subpath : ''}`,
        host: parsed.host,
        share: parsed.share
      };
    }

    if (platform === 'darwin') {
      const findMount = async () => {
        const mounts = await listMountedSmb({ platform, run, fsImpl });
        return mounts.find(m =>
          m.host.toLowerCase() === parsed.host.toLowerCase() &&
          m.share.toLowerCase() === parsed.share.toLowerCase()
        );
      };

      let found = await findMount();
      if (!found) {
        let script = `mount volume "${escapeAppleScriptString(parsed.smbUrl)}"`;
        if (user) {
          script += ` as user name "${escapeAppleScriptString(user)}"`;
          if (pass) script += ` with password "${escapeAppleScriptString(pass)}"`;
        }
        await run('osascript', ['-e', script], { timeout: 25000 });
        found = await findMount();
      }
      if (!found) {
        throw new Error(`SMB share ${parsed.host}/${parsed.share} did not mount.`);
      }
      const fullPath = parsed.subpath ? path.join(found.mountPoint, parsed.subpath) : found.mountPoint;
      const stat = await fsImpl.stat(fullPath).catch(() => null);
      if (!stat || !stat.isDirectory()) {
        throw new Error(`Mounted folder not found: ${fullPath}`);
      }
      return {
        mountPath: fullPath,
        label: `${parsed.host}/${parsed.share}${parsed.subpath ? '/' + parsed.subpath : ''}`,
        host: parsed.host,
        share: parsed.share
      };
    }

    if (platform === 'linux') {
      const uid = typeof process.getuid === 'function' ? process.getuid() : 1000;
      const gvfsPath = `/run/user/${uid}/gvfs/smb-share:server=${parsed.host},share=${parsed.share}`;
      const existing = await fsImpl.stat(gvfsPath).catch(() => null);
      if (!existing) {
        const authUrl = user
          ? `smb://${encodeURIComponent(user)}${pass ? ':' + encodeURIComponent(pass) : ''}@${parsed.host}/${encodeURIComponent(parsed.share)}`
          : parsed.smbUrl;
        await run('gio', ['mount', authUrl], { timeout: 20000 });
      }
      const fullPath = parsed.subpath ? path.join(gvfsPath, parsed.subpath) : gvfsPath;
      const stat = await fsImpl.stat(fullPath).catch(() => null);
      if (!stat || !stat.isDirectory()) {
        throw new Error(`SMB share not accessible at ${fullPath}`);
      }
      return {
        mountPath: fullPath,
        label: `${parsed.host}/${parsed.share}${parsed.subpath ? '/' + parsed.subpath : ''}`,
        host: parsed.host,
        share: parsed.share
      };
    }

    throw new Error(`SMB mounting is not supported on ${platform}`);
  } catch (error) {
    throw sanitizeError(error, pass);
  }
}

const VIDEO_EXTS = new Set(['mp4', 'm4v', 'mov', 'webm', 'ogv', 'avi', 'wmv', 'ts', 'mpg', 'mpeg', 'mkv']);

function isWithinRoot(rootPath, targetPath) {
  const root = path.resolve(String(rootPath || ''));
  const target = path.resolve(String(targetPath || ''));
  if (!root || !target) return false;
  const rel = path.relative(root, target);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

async function browseSmbDirectory({ rootPath, dirPath = '', extensions = [], fsImpl = fs } = {}) {
  const root = path.resolve(String(rootPath || ''));
  const target = dirPath ? path.resolve(String(dirPath)) : root;
  if (!root || !isWithinRoot(root, target)) {
    throw new Error('Folder path is outside the connected SMB share.');
  }
  const allowedExts = new Set((Array.isArray(extensions) ? extensions : []).map(e => String(e).toLowerCase()));
  const entries = await fsImpl.readdir(target, { withFileTypes: true });
  const folders = [];
  const files = [];
  for (const entry of entries) {
    if (!entry.name || entry.name.startsWith('.')) continue;
    const full = path.join(target, entry.name);
    if (entry.isDirectory()) {
      folders.push({ name: entry.name, path: full });
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).slice(1).toLowerCase();
      if (allowedExts.size && !allowedExts.has(ext)) continue;
      files.push({
        name: entry.name,
        path: full,
        ext,
        mediaType: VIDEO_EXTS.has(ext) ? 'video' : 'audio'
      });
    }
  }
  folders.sort((a, b) => a.name.localeCompare(b.name));
  files.sort((a, b) => a.name.localeCompare(b.name));
  return { path: target, rootPath: root, folders, files };
}

module.exports = {
  parseSmbTarget,
  parseMacMounts,
  listMountedSmb,
  connectSmb,
  browseSmbDirectory,
  isWithinRoot,
  isNetworkUncPath
};
