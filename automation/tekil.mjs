// Hazır bir konu dosyasından tek video üretir: `npm run tekil -- ornek/konu.json`.
// Konu dosyasını elle vermek onay sayılır. Hata: log + DURDU.txt + çıkış kodu 1.
import {PipelineError, initLog, loadConfig, loadEnv, log, readJson, reportStop} from './lib/core.mjs';
import {runOnce} from './lib/pipeline.mjs';

loadEnv();
const cfg = loadConfig();
const file = initLog(cfg);
try {
  const src = process.argv[2];
  const topic = src && readJson(src, null);
  if (!topic) throw new PipelineError('tekil', `Konu dosyası okunamadı: ${src}`);
  log.info('tekil', `--- ${topic.baslik} ---`);
  const r = await runOnce({topic, kaynak: 'tekil'});
  log.info('tekil', `bitti: ${r.id} → ${r.archive}`);
} catch (e) {
  reportStop(cfg, e, file);
  process.exitCode = 1;
}
