const {test} = require('node:test');
const assert = require('node:assert/strict');
const {matchPlaylist,playlistText} = require('../app/playlists.cjs');
const catalog = [
  {id:'a',name:'same.mp4',path:'C:\\A\\same.mp4'},
  {id:'b',name:'same.mp4',path:'C:\\B\\same.mp4'},
  {id:'ja',name:'日本語.mp4',path:'C:\\B\\日本語.mp4'}
];
test('M3U full paths win over basename matches, including Windows file URLs',() => {
  assert.deepEqual(matchPlaylist(['c:/b/same.mp4','file:///C:/B/%E6%97%A5%E6%9C%AC%E8%AA%9E.mp4'],catalog,'win32'),{ids:['b','ja'],ambiguous:0,missing:0});
  assert.deepEqual(matchPlaylist(['C:\\missing\\same.mp4'],catalog,'win32'),{ids:[],ambiguous:0,missing:1});
});
test('ambiguous names are skipped, while unique relative folder paths work',() => {
  assert.deepEqual(matchPlaylist(['same.mp4','B/same.mp4'],catalog,'win32'),{ids:['b'],ambiguous:1,missing:0});
});
test('M3U export and import preserve order and duplicate entries with same-name files',() => {
  const ids = ['b','a','b','ja'];
  const text = playlistText(ids,catalog);
  assert.deepEqual(matchPlaylist(text.split('\n'),catalog,'win32').ids,ids);
});
test('POSIX matching remains case sensitive and remote media round-trips',() => {
  const items = [{id:'u',path:'/Media/A.mp4',name:'A.mp4'},
    {id:'yt',youtube:'abcdefghijk',name:'YouTube'},{id:'url',url:'https://example.test/media.mp4',name:'Remote'}];
  assert.deepEqual(matchPlaylist(['/media/a.mp4'],items,'linux').ids,[]);
  assert.deepEqual(matchPlaylist(playlistText(['u','yt','url'],items).split('\n'),items,'linux').ids,['u','yt','url']);
});
