const assert = require('node:assert/strict');

// Run with ONIGIRI_SMOKE=1 ONIGIRI_AUDIO_SMOKE_ONLY=1 and an MP3
// supplied through ONIGIRI_SMOKE_FILE, using the Electron runtime.
module.exports = async ({js,wait}) => {
  await js(`(async () => {
    pausePlayback(); write('gaplessToggle',true); await play();
  })()`,true);
  await wait('Boolean(gapless?.active)');
  const resetPosition=await js('playbackTime()');
  await js(`(async () => {
    write('tuning',-31.77); write('normalize',true); segment=[1,8]; updateAudio();
    await resetAudioPlayback();
  })()`,true);
  await wait('!gapless.active && !media.paused');
  assert.ok(await js('playbackTime()')>=resetPosition-.1,'Reset preserves the gapless playback position');
  assert.equal(await js("value('tuning')"),'0');
  assert.equal(await js('media.playbackRate'),1);
  const tuningProof=await js(`(async () => {
    const results=[];
    for(const [hz,cents] of [[440,-31.77],[440*2**.25,15.641287]]) {
      const rate=48000,context=new OfflineAudioContext(2,rate*2,rate);
      await context.audioWorklet.addModule('./dsp.js');
      const source=context.createOscillator(),processor=new AudioWorkletNode(context,'onigiri-dsp',{outputChannelCount:[2]});
      source.frequency.value=hz;processor.parameters.get('ratio').value=2**(cents/1200);
      source.connect(processor).connect(context.destination);source.start();
      const samples=(await context.startRendering()).getChannelData(0),crossings=[],levels=[];
      for(let i=rate+1;i<samples.length;i++)if(samples[i-1]<=0&&samples[i]>0)crossings.push(i-1-samples[i-1]/(samples[i]-samples[i-1]));
      for(let i=rate;i+2400<=samples.length;i+=2400)levels.push(Math.sqrt(samples.slice(i,i+2400).reduce((sum,x)=>sum+x*x,0)/2400));
      results.push({hz:(crossings.length-1)*rate/(crossings.at(-1)-crossings[0]),ripple:20*Math.log10(Math.max(...levels)/Math.min(...levels))});
    }
    return results;
  })()`);
  for(const [i,target] of [432,528].entries()) {
    assert.ok(Math.abs(tuningProof[i].hz-target)<.1,JSON.stringify(tuningProof));
    assert.ok(tuningProof[i].ripple<.5,JSON.stringify(tuningProof));
  }
  console.log('Tuning AudioWorklet and reset during gapless MP3 playback passed',tuningProof);
};
