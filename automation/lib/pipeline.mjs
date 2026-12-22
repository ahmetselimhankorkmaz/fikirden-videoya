// Tek üretim turu: onaylı konu → senaryo → ses → render → arşiv. Her adım uretim/videoN/durum.json'a işlenir.
// Herhangi bir hata PipelineError olarak yukarı fırlatılır; çağıran komut durur.
import path from 'node:path';
import {PipelineError, loadConfig, log, readJson, rel, requireEnv, writeJson} from './core.mjs';
import {lastCta, markTopic, registerTopic} from './topics.mjs';
import {writeScript} from './script.mjs';
import {synthesize} from './voice.mjs';
import {renderVideo} from './render.mjs';
import {archive, nextVideoId} from './archive.mjs';
import {ttsText} from './brand.mjs';

// Konu zorunlu: insan onayından geçmemiş hiçbir fikir üretime girmez.
export const runOnce = async ({topic, kaynak = 'haftalik'} = {}) => {
  if (!topic) throw new PipelineError('konu', 'Onaylı konu verilmedi.');
  const cfg = loadConfig();
  // Ön kontrol: anahtar yoksa hiçbir klasör açmadan dur. (Claude için anahtar YOK: claude CLI + abonelik girişi.)
  requireEnv('ELEVENLABS_API_KEY', '.env dosyasına ekle (örnek: .env.example).');
  const id = nextVideoId(cfg);
  const dir = rel(cfg.paths.production, id);
  const stateFile = path.join(dir, 'durum.json');
  const step = (name, extra = {}) => writeJson(stateFile, {...readJson(stateFile, {id}), adim: name, guncelleme: new Date().toISOString(), ...extra});

  log.info('pipeline', `=== ${id} başlıyor ===`);
  step('konu');
  registerTopic(cfg, topic, kaynak);
  writeJson(path.join(dir, 'konu.json'), topic);

  step('senaryo', {konu: topic.baslik});
  const plan = await writeScript(cfg, topic, lastCta(cfg), dir);
  markTopic(cfg, topic.baslik, {cta: plan.ctaTuru, video: id});

  step('ses');
  const voice = await synthesize(cfg, plan, ttsText(plan.sahneler), dir);

  step('render');
  const rendered = await renderVideo(cfg, plan, voice, dir, id);

  step('arsiv');
  const arch = archive(cfg, id, plan, topic, rendered, dir);
  markTopic(cfg, topic.baslik, {durum: 'arsivlendi', arsiv: path.relative(rel(), arch.dir)});

  step('tamamlandi');
  log.info('pipeline', `=== ${id} bitti ===`);
  return {id, archive: arch.dir};
};
