const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const dlna = require('../app/dlna.cjs');
const smb = require('../app/smb.cjs');
const { startServer } = require('../app/server.cjs');

test('DLNA parseDeviceDescription resolves ContentDirectory controlURL', () => {
  const xml = `<?xml version="1.0"?>
  <root xmlns="urn:schemas-upnp-org:device-1-0">
    <device>
      <friendlyName>Home NAS</friendlyName>
      <manufacturer>Synology</manufacturer>
      <modelName>DS220+</modelName>
      <UDN>uuid:1234-5678</UDN>
      <serviceList>
        <service>
          <serviceType>urn:schemas-upnp-org:service:ContentDirectory:1</serviceType>
          <controlURL>/upnp/control/ContentDirectory1</controlURL>
        </service>
      </serviceList>
    </device>
  </root>`;
  const parsed = dlna.parseDeviceDescription(xml, 'http://192.168.1.50:50001/desc.xml');
  assert.equal(parsed.name, 'Home NAS');
  assert.equal(parsed.id, 'uuid:1234-5678');
  assert.equal(parsed.controlUrl, 'http://192.168.1.50:50001/upnp/control/ContentDirectory1');
});

test('DLNA parseDidlLite extracts containers and prefers media resources over thumbnails', () => {
  const didl = `<DIDL-Lite xmlns="urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:upnp="urn:schemas-upnp-org:metadata-1-0/upnp/">
    <container id="10" parentID="0" childCount="3">
      <dc:title>Music &amp; Concerts</dc:title>
    </container>
    <item id="101" parentID="10">
      <dc:title>Sample Track</dc:title>
      <upnp:class>object.item.audioItem.musicTrack</upnp:class>
      <upnp:albumArtURI>http://192.168.1.50:50001/art/101.jpg</upnp:albumArtURI>
      <res protocolInfo="http-get:*:image/jpeg:*">http://192.168.1.50:50001/thumb/101.jpg</res>
      <res protocolInfo="http-get:*:audio/flac:*" size="123456">http://192.168.1.50:50001/media/101.flac</res>
    </item>
  </DIDL-Lite>`;
  const result = dlna.parseDidlLite(didl);
  assert.equal(result.containers.length, 1);
  assert.equal(result.containers[0].title, 'Music & Concerts');
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].url, 'http://192.168.1.50:50001/media/101.flac');
  assert.equal(result.items[0].ext, 'flac');
  assert.equal(result.items[0].mediaType, 'audio');
});

test('DLNA SSRF guard allows LAN/loopback URLs and blocks metadata/public/non-HTTP URLs', async () => {
  assert.equal(await dlna.isAllowedDlnaUrl('http://192.168.1.20:8200/desc.xml'), true);
  assert.equal(await dlna.isAllowedDlnaUrl('http://10.0.0.5:5000/file.mp4'), true);
  assert.equal(await dlna.isAllowedDlnaUrl('http://127.0.0.1:9000/test.mp3'), true);
  assert.equal(await dlna.isAllowedDlnaUrl('http://169.254.169.254/latest/meta-data/'), false);
  assert.equal(await dlna.isAllowedDlnaUrl('http://8.8.8.8/test.mp3'), false);
  assert.equal(await dlna.isAllowedDlnaUrl('file:///etc/passwd'), false);
});

test('DLNA browse sends SOAP Browse request and decodes DIDL-Lite result', async () => {
  const srv = http.createServer((req, res) => {
    let body = '';
    req.on('data', c => { body += c; });
    req.on('end', () => {
      assert.match(body, /<ObjectID>0<\/ObjectID>/);
      res.writeHead(200, { 'Content-Type': 'text/xml; charset="utf-8"' });
      res.end(`<?xml version="1.0"?>
        <s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/">
          <s:Body>
            <u:BrowseResponse xmlns:u="urn:schemas-upnp-org:service:ContentDirectory:1">
              <Result>&lt;DIDL-Lite&gt;&lt;item id=&quot;1&quot; parentID=&quot;0&quot;&gt;&lt;dc:title&gt;Live Video&lt;/dc:title&gt;&lt;upnp:class&gt;object.item.videoItem&lt;/upnp:class&gt;&lt;res protocolInfo=&quot;http-get:*:video/mp4:*&quot;&gt;http://127.0.0.1:12345/v.mp4&lt;/res&gt;&lt;/item&gt;&lt;/DIDL-Lite&gt;</Result>
              <NumberReturned>1</NumberReturned>
              <TotalMatches>1</TotalMatches>
            </u:BrowseResponse>
          </s:Body>
        </s:Envelope>`);
    });
  });
  await new Promise(resolve => srv.listen(0, '127.0.0.1', resolve));
  try {
    const port = srv.address().port;
    const out = await dlna.browse({ controlUrl: `http://127.0.0.1:${port}/ctl`, objectId: '0' });
    assert.equal(out.items.length, 1);
    assert.equal(out.items[0].title, 'Live Video');
    assert.equal(out.items[0].ext, 'mp4');
  } finally {
    srv.close();
  }
});

test('SMB parseSmbTarget and parseMacMounts handle smb://, UNC, traversal, and macOS mounts', () => {
  const smbUrl = smb.parseSmbTarget('smb://alice:secret@nas.local/music/jazz');
  assert.equal(smbUrl.host, 'nas.local');
  assert.equal(smbUrl.share, 'music');
  assert.equal(smbUrl.subpath, 'jazz');
  assert.equal(smbUrl.username, 'alice');
  assert.equal(smbUrl.uncPath, '\\\\nas.local\\music\\jazz');

  const unc = smb.parseSmbTarget('\\\\192.168.1.10\\Videos\\2026');
  assert.equal(unc.host, '192.168.1.10');
  assert.equal(unc.share, 'Videos');
  assert.equal(unc.subpath, '2026');

  assert.throws(() => smb.parseSmbTarget('smb://nas/share/../secret'));
  assert.throws(() => smb.parseSmbTarget('http://nas/share'));

  const mounts = smb.parseMacMounts('//alice@nas.local/music on /Volumes/music (smbfs, nodev, nosuid)\n/dev/disk3s1 on / (apfs)');
  assert.equal(mounts.length, 1);
  assert.equal(mounts[0].mountPoint, '/Volumes/music');
});

test('SMB connectSmb masks passwords on failure and returns mount path on success', async () => {
  const calls = [];
  const res = await smb.connectSmb({
    target: 'smb://192.168.1.10/media',
    username: 'bob',
    password: 'pw',
    platform: 'win32',
    run: async (cmd, args) => { calls.push([cmd, args]); return { stdout: '' }; },
    fsImpl: { stat: async () => ({ isDirectory: () => true }) }
  });
  assert.equal(res.mountPath, '\\\\192.168.1.10\\media');
  assert.equal(calls[0][0], 'net');

  await assert.rejects(
    () => smb.connectSmb({
      target: 'smb://192.168.1.10/media',
      username: 'bob',
      password: 'superSecretPassword',
      platform: 'win32',
      run: async () => { throw new Error('Failed with superSecretPassword'); },
      fsImpl: { stat: async () => null }
    }),
    err => !err.message.includes('superSecretPassword') && err.message.includes('***')
  );
});

test('LAN server proxies DLNA Range media and enforces control permission for DLNA/SMB routes', async () => {
  const payload = Buffer.from('0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ');
  const upstream = http.createServer((req, res) => {
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
    if (range) {
      const start = Number(range[1]);
      const end = range[2] ? Math.min(payload.length - 1, Number(range[2])) : payload.length - 1;
      res.writeHead(206, {
        'Content-Type': 'audio/mpeg',
        'Content-Range': `bytes ${start}-${end}/${payload.length}`,
        'Content-Length': String(end - start + 1),
        'Accept-Ranges': 'bytes'
      });
      return res.end(req.method === 'HEAD' ? undefined : payload.subarray(start, end + 1));
    }
    res.writeHead(200, { 'Content-Type': 'audio/mpeg', 'Content-Length': String(payload.length) });
    res.end(req.method === 'HEAD' ? undefined : payload);
  });
  await new Promise(resolve => upstream.listen(0, '127.0.0.1', resolve));
  const upPort = upstream.address().port;

  const files = new Map([[
    'dlna-1',
    {
      id: 'dlna-1',
      name: 'NAS Track.mp3',
      path: '',
      dlna: { url: `http://127.0.0.1:${upPort}/track.mp3`, serverName: 'Home NAS', mime: 'audio/mpeg', ext: 'mp3' }
    }
  ]]);
  const shared = new Set(['dlna-1']);
  const server = await startServer({
    address: '127.0.0.1',
    files,
    shared: () => shared,
    state: () => ({}),
    control: () => true
  });

  try {
    // Desktop key route range proxy check
    const rangeRes = await fetch(`${server.url}/desktop/dlna-1?key=${server.desktopKey}`, {
      headers: { Range: 'bytes=4-9' }
    });
    assert.equal(rangeRes.status, 206);
    assert.equal(await rangeRes.text(), '456789');

    // Authenticate a local browser session (control: true)
    const token = new URL(server.browserUrl()).hash.split('connect=')[1];
    const connRes = await fetch(`${server.url}/connect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: server.url },
      body: JSON.stringify({ token })
    });
    assert.equal(connRes.status, 200);
    const cookie = connRes.headers.get('set-cookie').split(';')[0];

    // /capabilities includes control: true
    const capsRes = await fetch(`${server.url}/capabilities`, { headers: { Cookie: cookie } });
    assert.equal(capsRes.status, 200);
    const caps = await capsRes.json();
    assert.equal(caps.control, true);

    // /library includes sourceType: 'dlna'
    const libRes = await fetch(`${server.url}/library`, { headers: { Cookie: cookie } });
    assert.equal(libRes.status, 200);
    const lib = await libRes.json();
    assert.equal(lib[0].sourceType, 'dlna');
    assert.equal(lib[0].folder, 'Home NAS');

    // Revoking control permission blocks /dlna/servers with 403
    const devId = server.devices()[0].id;
    server.permission(devId, false);
    const denied = await fetch(`${server.url}/dlna/servers`, { headers: { Cookie: cookie } });
    assert.equal(denied.status, 403);
  } finally {
    server.close();
    upstream.close();
  }
});

test('LAN SSE /events and /state?mirror=1 stream host state and respect share scope', async () => {
  const files = new Map([
    ['track-1', { id: 'track-1', name: 'Track 1.mp3', path: __filename }],
    ['track-2', { id: 'track-2', name: 'Track 2.mp3', path: __filename }]
  ]);
  const shared = new Set(['track-1', 'track-2']);
  let hostPlayback = {
    currentId: 'track-1',
    title: 'Track 1',
    time: 42.5,
    duration: 180,
    playing: true,
    speed: 1.25,
    purpose: 'music',
    updatedAt: Date.now()
  };

  const server = await startServer({
    address: '127.0.0.1',
    files,
    shared: () => shared,
    state: () => hostPlayback,
    control: () => true
  });

  try {
    const token = new URL(server.browserUrl()).hash.split('connect=')[1];
    const connRes = await fetch(`${server.url}/connect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: server.url },
      body: JSON.stringify({ token })
    });
    const cookie = connRes.headers.get('set-cookie').split(';')[0];
    const devId = server.devices()[0].id;
    server.permission(devId, false);

    // Without mirror=1, non-control device sees only { control: false }
    const plainState = await (await fetch(`${server.url}/state`, { headers: { Cookie: cookie } })).json();
    assert.deepEqual(plainState, { control: false });

    // With mirror=1, non-control device sees shared track sync info
    const mirrorState = await (await fetch(`${server.url}/state?mirror=1`, { headers: { Cookie: cookie } })).json();
    assert.equal(mirrorState.mirrorOnly, true);
    assert.equal(mirrorState.currentId, 'track-1');
    assert.equal(mirrorState.time, 42.5);
    assert.equal(mirrorState.playing, true);
    assert.equal(mirrorState.speed, 1.25);

    // Restrict share scope so track-1 is excluded -> mirror state hides it
    server.configureDevice(devId, { sharedIds: ['track-2'] });
    const scopedMirror = await (await fetch(`${server.url}/state?mirror=1`, { headers: { Cookie: cookie } })).json();
    assert.equal(scopedMirror.currentId, null);
    assert.equal(scopedMirror.playing, false);

    // SSE /events delivers initial event and live notifyState() updates
    server.configureDevice(devId, { sharedIds: null });
    const ac = new AbortController();
    const sseRes = await fetch(`${server.url}/events`, { headers: { Cookie: cookie }, signal: ac.signal });
    assert.equal(sseRes.status, 200);
    assert.match(sseRes.headers.get('content-type'), /text\/event-stream/);
    const reader = sseRes.body.getReader();
    const dec = new TextDecoder();
    let buffer = '';
    while (!buffer.includes('\n\n')) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += dec.decode(value, { stream: true });
    }
    assert.match(buffer, /event: state/);
    assert.match(buffer, /"currentId":"track-1"/);

    hostPlayback = { ...hostPlayback, currentId: 'track-2', title: 'Track 2', time: 0, playing: false };
    server.notifyState();
    let nextChunk = '';
    while (!nextChunk.includes('"currentId":"track-2"')) {
      const { value, done } = await reader.read();
      if (done) break;
      nextChunk += dec.decode(value, { stream: true });
    }
    assert.match(nextChunk, /"playing":false/);
    ac.abort();
  } finally {
    server.close();
  }
});

test('SMB browseSmbDirectory lists folders and media files and blocks traversal outside root', async () => {
  const fs = require('node:fs/promises');
  const os = require('node:os');
  const path = require('node:path');
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'onigiri-smb-browse-'));
  try {
    await fs.mkdir(path.join(root, 'Anime'));
    await fs.mkdir(path.join(root, '.hidden'));
    await fs.writeFile(path.join(root, 'song.flac'), '');
    await fs.writeFile(path.join(root, 'notes.txt'), '');
    await fs.writeFile(path.join(root, 'Anime', 'ep01.mp4'), '');

    const top = await smb.browseSmbDirectory({ rootPath: root, extensions: ['mp4', 'flac'] });
    assert.deepEqual(top.folders.map(f => f.name), ['Anime']);
    assert.deepEqual(top.files.map(f => ({ name: f.name, mediaType: f.mediaType })), [{ name: 'song.flac', mediaType: 'audio' }]);

    const sub = await smb.browseSmbDirectory({ rootPath: root, dirPath: path.join(root, 'Anime'), extensions: ['mp4', 'flac'] });
    assert.equal(sub.files.length, 1);
    assert.equal(sub.files[0].name, 'ep01.mp4');
    assert.equal(sub.files[0].mediaType, 'video');

    await assert.rejects(
      () => smb.browseSmbDirectory({ rootPath: root, dirPath: path.dirname(root), extensions: ['mp4'] }),
      /outside/
    );
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
