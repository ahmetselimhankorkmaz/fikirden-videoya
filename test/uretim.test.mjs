import assert from 'node:assert/strict';
import test from 'node:test';
import {checkTts, spokenWords, ttsText} from '../automation/lib/brand.mjs';
import {loadConfig, readJson, rel} from '../automation/lib/core.mjs';
import {runOnce} from '../automation/lib/pipeline.mjs';
import {buildProps} from '../automation/lib/render.mjs';
import {anchorIndexes, checkScript} from '../automation/lib/script.mjs';

const plan = readJson(rel('ornek', 'plan.json'));
const words = readJson(rel('ornek', 'kelimeler.json'));
const konu = readJson(rel('ornek', 'konu.json'));
const urls = new Set(konu.kaynaklar.map((k) => k.url));
const kopya = () => structuredClone(plan);

test('gerçek üretimden gelen örnek senaryo kurallardan geçer', () => {
  assert.deepEqual(checkScript(plan, urls, konu.araclar), []);
});

test('kaynak listesinde olmayan URL reddedilir', () => {
  const s = kopya();
  s.kaynaklar.push({url: 'https://ornek.invalid/uydurma', baslik: 'uydurma'});
  assert.ok(checkScript(s, urls, konu.araclar).some((e) => e.includes('ornek.invalid')));
});

test('uydurma kişisel deneyim reddedilir', () => {
  const s = kopya();
  s.sahneler[1].tts += ' Ben de denedim.';
  assert.ok(checkTts(s.sahneler, konu.araclar).some((e) => e.includes('birinci tekil')));
});

test('seslendirmede geçmeyen kelimeye bağlı plan reddedilir', () => {
  const s = kopya();
  s.sahneler[0].planlar[1].kelime = 'zürafa';
  assert.equal(anchorIndexes(s.sahneler[0])[1], -1);
  assert.ok(checkScript(s, urls, konu.araclar).some((e) => e.includes('zürafa')));
});

test('her plan bağlı olduğu kelimeden 2 kare önce başlar', () => {
  const props = buildProps(loadConfig(), plan, words, null);
  const ilk = plan.sahneler[0];
  const k = anchorIndexes(ilk)[1];
  assert.equal(props.shots[1].start, Math.round(words[0][k].s * 30) - 2);
});

test('planlar boşluksuz ve sıralı dizilir', () => {
  const {shots, total} = buildProps(loadConfig(), plan, words, null);
  shots.forEach((s, i) => assert.equal(s.end, shots[i + 1]?.start ?? total));
  assert.equal(shots[0].start, 0);
});

test('ses etiketleri kelime sayılmaz, Claude fonetik yazılır', () => {
  assert.deepEqual(spokenWords('[calm] Merhaba dünya.'), ['Merhaba', 'dünya.']);
  assert.equal(ttsText([{tts: '[calm] Claude aç.'}]), '[calm] Klod aç.');
});

test('onaylı konu olmadan üretim başlamaz', async () => {
  await assert.rejects(runOnce(), /Onaylı konu verilmedi/);
});
