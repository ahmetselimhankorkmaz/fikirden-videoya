// Anahtarsız deneme: `npm run ornek`. ornek/ içindeki hazır plan ve kelime zamanlarından sessiz video üretir.
// Claude ve ElevenLabs adımları atlanır; geri kalan her şey gerçek üretimle aynıdır.
import fs from 'node:fs';
import {initLog, loadConfig, readJson, rel, reportStop} from './lib/core.mjs';
import {renderVideo} from './lib/render.mjs';

const cfg = loadConfig();
const file = initLog(cfg);
try {
  const dir = rel('out', 'ornek');
  fs.mkdirSync(dir, {recursive: true});
  const plan = readJson(rel('ornek', 'plan.json'));
  const sceneWords = readJson(rel('ornek', 'kelimeler.json'));
  const r = await renderVideo(cfg, plan, {mp3: null, sceneWords}, dir, 'ornek');
  console.log(`Hazır: ${r.video}`);
} catch (e) {
  reportStop(cfg, e, file);
  process.exitCode = 1;
}
