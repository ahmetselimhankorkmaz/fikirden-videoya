// 4b) ARŞİV + PERFORMANS KAYDI: arsiv/<tarih>_<videoN>_<kategori>/ altında video, kapak, metinler, performans.json.
import fs from 'node:fs';
import path from 'node:path';
import {log, rel, slug, writeJson} from './core.mjs';

export const nextVideoId = (cfg) => {
  const dir = rel(cfg.paths.production);
  fs.mkdirSync(dir, {recursive: true});
  const nums = fs.readdirSync(dir).map((d) => Number(d.match(/^video(\d+)$/)?.[1])).filter(Boolean);
  return `video${(nums.length ? Math.max(...nums) : 0) + 1}`;
};

export const archive = (cfg, id, plan, topic, rendered, workDir) => {
  const date = new Date().toISOString().slice(0, 10);
  const dir = rel(cfg.paths.archive, `${date}_${id}_${slug(plan.tur ?? topic.tur)}`);
  fs.mkdirSync(dir, {recursive: true});
  for (const f of ['video.mp4', 'kapak.png', 'senaryo.md', 'elevenlabs-metni.txt', 'seslendirme.mp3', 'plan.json']) {
    fs.copyFileSync(path.join(workDir, f), path.join(dir, f));
  }
  const caption = `${plan.instagramAciklama.trim()}\n\n${plan.hashtagler.join(' ')}`;
  fs.writeFileSync(path.join(dir, 'aciklama.txt'), caption + '\n');
  const record = {
    id,
    baslik: plan.baslik,
    kategori: plan.tur,
    kancaTuru: plan.kancaTuru,
    ctaTuru: plan.ctaTuru,
    konuPuani: topic.toplam,
    kaynaklar: plan.kaynaklar,
    sureSn: Number(rendered.sec.toFixed(2)),
    uretimTarihi: new Date().toISOString(),
    yayinTarihi: null,
    metrikler: {goruntulenme: null, erisim: null, kaydetme: null, paylasim: null, yorum: null, yeniTakipci: null},
  };
  writeJson(path.join(dir, 'performans.json'), record);
  log.info('arsiv', `Arşivlendi: ${path.relative(rel(), dir)}`);
  return {dir, caption};
};
