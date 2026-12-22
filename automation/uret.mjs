// Onaylanan haftalık fikirleri sırayla üretir: `npm run uret` (en son hafta) ya da `npm run uret -- 2026-11-21`.
// Onay: automation/haftalik/<tarih>/onay.json = {"onaylanan": [1, 3, 4]}.
// Üretilen fikir fikirler.json'da durum: 'uretildi' + video kimliği alır; yeniden çalıştırınca kalanlardan devam eder.
// Herhangi bir hata: DURDU.txt + çıkış kodu 1 (sıradaki fikre geçilmez).
import path from 'node:path';
import {PipelineError, initLog, loadConfig, loadEnv, log, readJson, rel, reportStop, writeJson} from './lib/core.mjs';
import {latestWeek, weekDir} from './lib/weekly.mjs';
import {runOnce} from './lib/pipeline.mjs';

loadEnv();
const cfg = loadConfig();
const file = initLog(cfg);
try {
  const date = process.argv[2] ?? latestWeek(cfg);
  if (!date) throw new PipelineError('uret', 'Haftalık fikir klasörü yok. Önce `npm run haftalik`.');
  const dir = weekDir(cfg, date);
  const fFile = path.join(dir, 'fikirler.json');
  const data = readJson(fFile, null);
  const onay = readJson(path.join(dir, 'onay.json'), null);
  if (!data) throw new PipelineError('uret', `${fFile} yok.`);
  if (!onay?.onaylanan?.length) throw new PipelineError('uret', `${date} için onay yok (onay.json). Fikirler onaylanmadan üretim yapılmaz.`);
  const queue = data.fikirler.filter((f) => onay.onaylanan.includes(f.no) && f.durum !== 'uretildi');
  log.info('uret', `${date}: ${onay.onaylanan.length} onaylı fikir, ${queue.length} tanesi üretilecek.`);
  for (const f of queue) {
    log.info('uret', `--- ${f.no}. ${f.baslik} ---`);
    f.durum = 'uretiliyor';
    writeJson(fFile, data);
    const r = await runOnce({topic: f, kaynak: `haftalik ${date} #${f.no}`});
    Object.assign(f, {durum: 'uretildi', video: r.id, arsiv: path.relative(rel(), r.archive)});
    writeJson(fFile, data);
  }
  if (data.fikirler.every((f) => !onay.onaylanan.includes(f.no) || f.durum === 'uretildi')) {
    data.durum = 'uretildi';
    writeJson(fFile, data);
  }
  log.info('uret', `${date}: bitti.`);
} catch (e) {
  reportStop(cfg, e, file);
  process.exitCode = 1;
}
