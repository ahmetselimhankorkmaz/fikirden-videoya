// Haftalık fikir araştırması : `npm run haftalik`.
// `npm run haftalik -- --devam`: en son hafta klasöründeki araştırma notlarından devam eder.
// `npm run haftalik -- --ek`: en son haftaya, o haftanın adaylarını hariç tutan taze araştırmayla 3 ek fikir (ek-fikirler.md). `--not "yön"` ile yönlendir; her tur ek2, ek3... olarak ayrı kaydedilir.
// Çıktı: automation/haftalik/<tarih>/fikirler.md — onaylananları onay.json'a yaz, sonra `npm run uret`.
import {initLog, loadConfig, loadEnv, reportStop} from './lib/core.mjs';
import {runExtra, runWeekly} from './lib/weekly.mjs';

loadEnv();
const cfg = loadConfig();
const file = initLog(cfg);
try {
  if (process.argv.includes('--ek')) {
    const i = process.argv.indexOf('--not');
    await runExtra(cfg, {not: i > 0 ? process.argv[i + 1] : '', resume: process.argv.includes('--devam')});
  }
  else await runWeekly(cfg, {resume: process.argv.includes('--devam')});
} catch (e) {
  reportStop(cfg, e, file);
  process.exitCode = 1;
}
