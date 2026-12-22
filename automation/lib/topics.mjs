// İşlenen konuların kaydı: aynı ders iki kez üretilmesin, art arda aynı çağrı (CTA) kullanılmasın.
import {readJson, rel, writeJson} from './core.mjs';

// Dışarıdan gelen (haftalık onaylı) konuyu işlenenlere ekler.
export const registerTopic = (cfg, topic, kaynak) => {
  const file = rel(cfg.paths.topics);
  const done = readJson(file, []);
  done.push({konu: topic.baslik, tur: topic.tur, tarih: new Date().toISOString().slice(0, 10), kaynak, durum: 'secildi'});
  writeJson(file, done);
};

export const markTopic = (cfg, baslik, patch) => {
  const file = rel(cfg.paths.topics);
  const done = readJson(file, []);
  const item = [...done].reverse().find((d) => d.konu === baslik);
  if (item) Object.assign(item, patch);
  writeJson(file, done);
};

export const lastCta = (cfg) => {
  const done = readJson(rel(cfg.paths.topics), []);
  return [...done].reverse().find((d) => d.cta)?.cta ?? null;
};
