const {test} = require('node:test');
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const fs = require('node:fs');
require('../app/dsp-core.js');
const cents528 = 15.641287;
test('desktop, LAN playback and host controls tune C5 to 528 Hz',()=>{
  for(const file of ['index.html','browser.html']) {
    const html=fs.readFileSync(require.resolve('../app/'+file),'utf8');
    for(const [,cents] of html.matchAll(/value="([\d.]+)">C5 = 528 Hz/g)) {
      assert.ok(Math.abs(440*2**(.25+Number(cents)/1200)-528)<.0001);
      assert.equal(Number(cents),cents528);
    }
  }
});

function render(input,rate,cents,block=128,right=input,core=new OnigiriDSPCore(rate,null)) {
  const output=[new Float32Array(input.length),new Float32Array(input.length)];
  for(let offset=0;offset<input.length;offset+=block) {
    const end=Math.min(input.length,offset+block);
    core.process([input.subarray(offset,end),right.subarray(offset,end)],
      output.map(channel=>channel.subarray(offset,end)),2**(cents/1200),false);
  }
  return output;
}
function measure(samples,rate) {
  const crossings=[],levels=[],start=Math.floor(rate*.5),window=Math.round(rate*.05);
  let armed=false;
  for(let i=start+1;i<samples.length;i++) {
    assert.ok(Number.isFinite(samples[i]));
    // Hysteresis rejects tiny extra crossings from lossy codec noise.
    if(samples[i]<-.02)armed=true;
    if(armed && samples[i-1]<=.02 && samples[i]>.02){
      crossings.push(i-1+(.02-samples[i-1])/(samples[i]-samples[i-1]));armed=false;
    }
  }
  for(let i=start;i+window<=samples.length;i+=window) {
    let energy=0;for(let j=i;j<i+window;j++)energy+=samples[j]**2;
    levels.push(Math.sqrt(energy/window));
  }
  return {hz:(crossings.length-1)*rate/(crossings.at(-1)-crossings[0]),
    ripple:20*Math.log10(Math.max(...levels)/Math.min(...levels)),rms:Math.min(...levels)};
}
for(const rate of [44100,48000,96000,192000]) {
  test(`tuning is stable and stereo-coherent at ${rate} Hz`,()=>{
    for(const [hz,cents] of [[110,-31.77],[440,-31.77],[523.2511306,cents528],[6000,cents528]]) {
      const input=Float32Array.from({length:rate*1.5},(_,i)=>.4*Math.sin(2*Math.PI*hz*i/rate));
      const opposite=Float32Array.from(input,x=>-x);
      const [left,right]=render(input,rate,cents,128,opposite);
      const measured=measure(left,rate),expected=hz*2**(cents/1200);
      assert.ok(Math.abs(1200*Math.log2(measured.hz/expected))<1,JSON.stringify({hz,rate,...measured}));
      assert.ok(measured.ripple<.5,`Periodic volume ripple: ${JSON.stringify({hz,rate,...measured})}`);
      assert.ok(measured.rms>.2,'tuning must not mute the source');
      assert.ok(left.every((x,i)=>Math.abs(x+right[i])<1e-5),'preserve opposite stereo phases');
    }
  });
}
test('worklet and fallback block sizes agree; disabling tuning returns to exact bypass',()=>{
  const rate=48000,input=Float32Array.from({length:rate},(_,i)=>.3*Math.sin(2*Math.PI*440*i/rate));
  const core=new OnigiriDSPCore(rate,null);
  const [small]=render(input,rate,-31.77,128,input,core),[large]=render(input,rate,-31.77,1024);
  assert.deepEqual(small,large);
  const [dry]=render(input,rate,0,128,input,core);
  assert.deepEqual(dry.slice(rate/2),input.slice(rate/2));
  assert.equal(core.shifter.frames,0,'bypass should stop FFT work and discard old audio');
  const [again]=render(input,rate,cents528,128,input,core);
  assert.ok(measure(again,rate).ripple<.5,'retuning after reset must warm up cleanly');
});
test('crossfeed uses the tuned signal without mixing the original pitch back in',()=>{
  const rate=48000,core=new OnigiriDSPCore(rate,null);
  const input=Float32Array.from({length:rate*2},(_,i)=>.4*Math.sin(2*Math.PI*440*i/rate));
  const output=new Float32Array(input.length);
  core.process([input,input],[output,new Float32Array(input.length)],432/440,false,0,1);
  const measured=measure(output,rate);
  assert.ok(Math.abs(measured.hz-432)<.1);
  assert.ok(measured.ripple<.5,JSON.stringify(measured));
});
test('decoded MP3 remains stable at both tuning presets',t=>{
  const ffmpeg=process.env.ONIGIRI_TEST_FFMPEG;
  if(!ffmpeg)return t.skip('Set ONIGIRI_TEST_FFMPEG to test MP3 encoding and decoding');
  for(const [hz,cents,target] of [[440,-31.77,432],[523.2511306,cents528,528]]) {
    const encoded=execFileSync(ffmpeg,['-v','error','-f','lavfi','-i',`sine=frequency=${hz}:sample_rate=48000:duration=2`,
      '-c:a','libmp3lame','-b:a','192k','-f','mp3','pipe:1']);
    const decoded=execFileSync(ffmpeg,['-v','error','-i','pipe:0','-f','f32le','-ac','1','pipe:1'],{input:encoded});
    const input=Float32Array.from({length:decoded.length/4},(_,i)=>decoded.readFloatLE(i*4));
    // Streaming MP3 has encoder padding; measure its settled middle section.
    const [output]=render(input.subarray(0,48000*1.8),48000,cents);
    const measured=measure(output,48000);
    assert.ok(Math.abs(measured.hz-target)<.1,JSON.stringify(measured));
    assert.ok(measured.ripple<.5,JSON.stringify(measured));
  }
});
test('Signalsmith Stretch WASM engine processes stereo audio cleanly without dropouts',()=>{
  const rate=48000,input=Float32Array.from({length:rate*2},(_,i)=>.4*Math.sin(2*Math.PI*440*i/rate));
  const opposite=Float32Array.from(input,x=>-x);
  const core=new OnigiriDSPCore(rate);
  assert.equal(core.shifter.constructor.name,'SignalsmithWasmShifter');
  const [left,right]=render(input,rate,-31.77,128,opposite,core);
  const measured=measure(left,rate);
  assert.ok(Math.abs(measured.hz-432)<.5,JSON.stringify(measured));
  assert.ok(measured.ripple<.15,JSON.stringify(measured));
  assert.ok(measured.rms>.2);
  assert.ok(left.every((x,i)=>Math.abs(x+right[i])<5e-4),'preserve opposite stereo phases');
  const [large]=render(input,rate,-31.77,1024,opposite);
  const [small]=render(input,rate,-31.77,128,opposite);
  assert.deepEqual(small,large);
});
test('LAN tuning DSP handles empty/NaN buffers without poisoning audio and uses 4096 legacy buffer',()=>{
  const engineSrc=require('node:fs').readFileSync(require.resolve('../app/audio-engine.js'),'utf8');
  assert.match(engineSrc,/createScriptProcessor\(4096,2,2\)/);
  const core=new OnigiriDSPCore(48000);
  const ratio=2**(15.641287/1200);
  const outL=new Float32Array(128),outR=new Float32Array(128);
  core.process([new Float32Array(0)],[outL,outR],ratio,true);
  assert.ok(outL.every(Number.isFinite) && outR.every(Number.isFinite));
  const nanBuf=new Float32Array(128).fill(NaN);
  core.process([nanBuf,nanBuf],[outL,outR],ratio,true);
  assert.ok(outL.every(Number.isFinite) && outR.every(Number.isFinite));
  const sine=Float32Array.from({length:128},(_,i)=>.3*Math.sin(2*Math.PI*440*i/48000));
  for(let k=0;k<20;k++) core.process([sine,sine],[outL,outR],ratio,true);
  assert.ok(outL.every(Number.isFinite) && Math.max(...outL.map(Math.abs))>.05);
});
