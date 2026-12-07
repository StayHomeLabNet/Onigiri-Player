const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const player = fs.readFileSync(require.resolve('../app/player.js'),'utf8');
const browser = fs.readFileSync(require.resolve('../app/browser.js'),'utf8');
test('hidden browser track changes do not wait for suspended animation frames',async () => {
  const code = browser.slice(browser.indexOf('async function fadeTrack()'),browser.indexOf('function attachSubtitles('));
  const context = {fade:null,media:{paused:false},document:{hidden:true},requestAnimationFrame:()=>{throw Error('Hidden tabs do not deliver frames');}};
  vm.runInNewContext(code,context);
  await context.fadeTrack();
});

test('smart speed never slows a configured rate and stays within 3x',() => {
  const code = player.slice(player.indexOf('function pollSmartSpeed()'),player.indexOf('function updateTime()'));
  for (const rate of [.5,1,2,2.5,3]) {
    const context = {value:id => id === 'fineSpeed' ? rate : true,current:{},playbackPaused:() => false,
      replayRate:null,gapless:null,audio:{signalAnalyser:{fftSize:4,getByteTimeDomainData:a=>a.fill(128)}},
      smartSamples:null,smartBoosted:false,smartSilenceCount:0,Uint8Array,
      limit:(v,min,max)=>Math.min(max,Math.max(min,Number(v))),media:{playbackRate:rate},setSourceRate:()=>{}};
    vm.runInNewContext(code+';pollSmartSpeed();pollSmartSpeed();',context);
    assert.ok(context.media.playbackRate >= rate);
    assert.ok(context.media.playbackRate <= 3);
  }
});

test('native browser rate changes persist and become the default for the next source',() => {
  const select = {value:'1',options:[{value:'1'},{value:'.5'},{value:'3'}],append(option){this.options.push(option);}};
  const context = {$:()=>select,document:{createElement:()=>({})},
    media:{playbackRate:2.5,defaultPlaybackRate:1,readyState:1,getAttribute:()=>'/media/one'},
    saves:0,savePreferences(){this.saves++;},updateMediaSession:()=>{}};
  context.savePreferences = () => context.saves++;
  const helpers = browser.slice(browser.indexOf('function speedOption('),browser.indexOf('try { preference'));
  const handler = browser.match(/media.onratechange = \(\) => \{([\s\S]*?)\n\};/)[0];
  vm.runInNewContext(helpers+handler+';media.onratechange();',context);
  assert.equal(select.value,'2.5');
  assert.equal(context.media.defaultPlaybackRate,2.5);
  assert.equal(context.saves,1);
  context.media.playbackRate = 1;
  vm.runInNewContext('applyPlaybackSpeed()',context);
  assert.equal(context.media.playbackRate,2.5);
  context.media.readyState = 0;
  context.media.playbackRate = 1;
  context.media.onratechange();
  assert.equal(select.value,'2.5','ignore resets before metadata');
});
