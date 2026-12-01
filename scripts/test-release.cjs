const {test} = require('node:test');
const assert = require('node:assert/strict');
const {releaseAsset,newer} = require('../app/updater.cjs');
const {releaseRepository} = require('../app/package.json');

test('updater compares stable versions by numeric component', () => {
  assert.equal(newer('v0.10.0','0.9.0'),true);
  assert.equal(newer('v0.9.0','0.9.0'),false);
  assert.equal(newer('v0.9.1-beta.1','0.9.0'),false);
  assert.equal(newer('v0.8.12','0.9.0'),false);
});
test('updater requires the matching GitHub asset, architecture and digest', () => {
  const name = 'Onigiri-Player-0.10.0-macOS-arm64.zip';
  const release = {tag_name:'v0.10.0',assets:[{name,state:'uploaded',size:100,digest:'sha256:'+'a'.repeat(64),
    browser_download_url:`https://github.com/${releaseRepository}/releases/download/v0.10.0/${name}`}]};
  assert.equal(releaseAsset(release,{platform:'darwin',arch:'arm64'}).version,'0.10.0');
  assert.equal(releaseAsset(release,{platform:'darwin',arch:'x64'}),null);
  assert.equal(releaseAsset({...release,prerelease:true},{platform:'darwin',arch:'arm64'}),null);
  release.assets[0].digest = 'sha256:0000';
  assert.equal(releaseAsset(release,{platform:'darwin',arch:'arm64'}),null);
});
