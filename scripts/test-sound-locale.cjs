const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const sound = require('../app/sound-settings.js');
const locale = require('../app/locales.js');
const {appMenu} = require('../app/app-menu.cjs');

test('graphic EQ preserves custom gains and upgrades the original three-band settings', () => {
  const old = sound.migrate(null,6,-2,3);
  assert.equal(old.mode,'custom');
  assert.equal(old.customBands.length,10);
  assert.equal(old.customBands[0],6);
  assert.equal(old.customBands[5],-2);
  assert.equal(old.customBands[9],3);
  const named = sound.settings({...old,mode:'jazz'});
  assert.notDeepEqual(sound.bandValues(named),old.customBands);
  assert.deepEqual(sound.bandValues(sound.settings({...named,mode:'custom'})),old.customBands);
  assert.equal(sound.active(sound.settings({...old,enabled:false})),false);
  assert.equal(sound.headroom(sound.presets.flat.bands,100,48000),1);
  const stacked = Array(10).fill(12);
  const gain = sound.headroom(stacked,150,48000);
  assert.ok(gain > 0 && gain < .2);
  const response = sound.boostAt(sound.frequencies,stacked,48000).map(db => 10**(db/20)*gain*1.5);
  assert.ok(response.every(magnitude => magnitude <= 1.0001));
});

test('language selection matches Editor and locale changes include the native menu', () => {
  assert.deepEqual(Object.keys(locale.names),['en','ja','zh-CN','zh-TW','ko','es','fr','de']);
  assert.equal(locale.detect(['it-IT','fr-CA']),'fr');
  assert.equal(locale.detect('zh-Hant-HK'),'zh-TW');
  assert.equal(locale.detect('zh-Hans-SG'),'zh-CN');
  assert.equal(locale.detect('ko-KR'),'ko');
  assert.equal(locale.detect('pt-BR'),'en');
  assert.equal(locale.translate('de','Settings','設定'),'Einstellungen');
  assert.equal(locale.translate('de','{count} items','{count}項目',{count:4}),'Elemente: 4');
  for (const [lang,word] of [['zh-CN','编辑'],['zh-TW','編輯'],['ko','편집'],['es','Editar'],['fr','Modifier'],['de','Bearbeiten']]) {
    assert.ok(appMenu('darwin',lang,()=>{}).some(item => item.label === word));
  }
});

test('desktop and browser HTML labels have six additional-language entries', () => {
  for (const file of ['index.html','browser.html']) {
    for (const [,label] of fs.readFileSync(require.resolve('../app/'+file),'utf8')
      .matchAll(/data-en(?:-aria|-title|-placeholder)?="([^"]+)"/g)) {
      assert.ok(locale.messages[label]?.every(Boolean),file+' · '+label);
    }
  }
  for (const [label,values] of Object.entries(locale.messages)) {
    assert.equal(values.length,6,label);
    const params = text => Array.from(text.matchAll(/\{\w+\}/g),match => match[0]).sort();
    for (const value of values) assert.deepEqual(params(value),params(label),label);
  }
});
