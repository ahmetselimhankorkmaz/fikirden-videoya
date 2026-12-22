// 4) RENDER: plan + kelime zamanları → Reel props → Remotion (tek paket): video, kapak, sahne başına kontrol karesi.
// Görsel katman src/reel içinde: el yazısı başlık, yırtık kağıt, elle çizgi.
import fs from 'node:fs';
import path from 'node:path';
import {bundle} from '@remotion/bundler';
import {renderMedia, renderStill, selectComposition} from '@remotion/renderer';
import {PipelineError, ROOT, log, rel, writeJson} from './core.mjs';
import {anchorIndexes, norm} from './script.mjs';

const FPS = 30;
const browserExecutable = process.env.CHROME_PATH || null; // boşsa Remotion kendi tarayıcısını indirir
const fr = (sec) => Math.round(sec * FPS);

// Plan başı = çapa kelimesinin başlangıcı - 2 kare (kesim kelimeye otursun). İlk plan 0. karede.
export const buildProps = (cfg, plan, sceneWords, audioRel) => {
  const flat = sceneWords.flat();
  const total = Math.ceil(flat[flat.length - 1].e * FPS) + FPS; // son kelime + 1 sn
  const shots = [];
  plan.sahneler.forEach((sc, i) => {
    const ws = sceneWords[i];
    const idx = anchorIndexes(sc);
    sc.planlar.forEach((p, k) => {
      const w = ws[Math.max(0, idx[k])];
      const find = (word) => {
        const hit = word && ws.find((x) => norm(x.w) === norm(word));
        return hit ? fr(hit.s) : null;
      };
      shots.push({
        gorsel: p.gorsel,
        start: shots.length === 0 ? 0 : Math.max(0, fr(w.s) - 2),
        end: 0,
        metin: p.metin,
        alt: p.alt,
        logolar: p.logolar,
        maddeler: p.maddeler.map((m) => ({metin: m.metin, at: find(m.kelime)})),
        sohbet: p.sohbet,
        karsilastirma: p.karsilastirma,
        alinti: p.alinti,
        poz: p.poz,
        vurgu: p.vurgu,
      });
    });
  });
  // En az 8 kare; sıra bozulmasın.
  for (let k = 1; k < shots.length; k++) shots[k].start = Math.max(shots[k].start, shots[k - 1].start + 8);
  shots.forEach((s, k) => {
    s.i = k;
    s.end = shots[k + 1]?.start ?? total;
    const n = Math.max(1, s.maddeler.length);
    s.maddeler = s.maddeler.map((m, j) => ({...m, at: m.at != null && m.at >= s.start && m.at < s.end ? m.at : s.start + Math.round(((j + 0.6) * (s.end - s.start)) / (n + 0.6))}));
  });
  return {
    audio: audioRel,
    total,
    shots,
    words: sceneWords.flatMap((ws) => ws.map((w, k) => ({w: w.w, s: fr(w.s), e: fr(w.e), b: k === 0}))),
    cta: plan.ctaTuru,
    handle: cfg.video.handle,
  };
};

export const renderVideo = async (cfg, plan, voice, dir, id) => {
  // Ses public/ altında olmalı (staticFile).
  // Örnek modda (npm run ornek) ses yoktur; video sessiz üretilir.
  const audioRel = voice.mp3 ? `auto/${id}.mp3` : null;
  if (voice.mp3) {
    fs.mkdirSync(rel('public', 'auto'), {recursive: true});
    fs.copyFileSync(voice.mp3, rel('public', audioRel));
  }

  const props = buildProps(cfg, plan, voice.sceneWords, audioRel);
  const sec = props.total / FPS;
  if (sec < cfg.video.minSec - 5 || sec > cfg.video.maxSec + 5) {
    throw new PipelineError('render', `Video süresi ${sec.toFixed(1)} sn; ${cfg.video.minSec}-${cfg.video.maxSec} sn hedefinden çok uzak. Senaryo kısaltılmalı/uzatılmalı.`);
  }
  if (sec < cfg.video.minSec || sec > cfg.video.maxSec) log.warn('render', `Süre ${sec.toFixed(1)} sn (hedef ${cfg.video.minSec}-${cfg.video.maxSec}).`);
  const early = props.shots.filter((s) => s.start < 5 * FPS).length;
  const longest = Math.max(...props.shots.map((s) => s.end - s.start)) / FPS;
  log.info('render', `${props.shots.length} plan, ilk 5 sn'de ${early} plan, en uzun plan ${longest.toFixed(1)} sn.`);
  if (early < 4) log.warn('render', `İlk 5 sn'de yalnız ${early} plan var (hedef ≥4).`);
  writeJson(path.join(dir, 'props.json'), props);
  // Kapak: kısa başlık (tek *vurgu*) + tek simge (src/reel/cover.tsx).
  const coverProps = {...plan.kapak, handle: cfg.video.handle};
  writeJson(path.join(dir, 'kapak-props.json'), coverProps);

  try {
    log.info('render', 'Remotion paketleniyor...');
    const serveUrl = await bundle({entryPoint: path.join(ROOT, 'src', 'index.ts')});
    const comp = await selectComposition({serveUrl, id: cfg.video.composition, inputProps: props, browserExecutable});
    const video = path.join(dir, 'video.mp4');
    let last = -1;
    await renderMedia({
      serveUrl, composition: comp, inputProps: props, codec: 'h264', outputLocation: video,
      crf: 14, x264Preset: 'slow', audioBitrate: '320k', pixelFormat: 'yuv420p', timeoutInMilliseconds: 120000, browserExecutable,
      onProgress: ({progress}) => {
        const p = Math.floor(progress * 10);
        if (p !== last) (last = p), log.info('render', `%${p * 10}`);
      },
    });
    const cover = await selectComposition({serveUrl, id: cfg.video.coverComposition, inputProps: coverProps, browserExecutable});
    await renderStill({serveUrl, composition: cover, inputProps: coverProps, output: path.join(dir, 'kapak.png'), browserExecutable});
    fs.mkdirSync(path.join(dir, 'kontrol'), {recursive: true});
    for (const s of props.shots) {
      const frame = Math.min(s.end - 1, s.start + Math.round((s.end - s.start) * 0.7));
      await renderStill({serveUrl, composition: comp, inputProps: props, frame, scale: 0.5, browserExecutable, output: path.join(dir, 'kontrol', `plan${String(s.i + 1).padStart(2, '0')}-${s.gorsel}.png`)});
    }
    log.info('render', `video.mp4 (${sec.toFixed(1)} sn), kapak.png ve ${props.shots.length} kontrol karesi hazır.`);
    return {video, cover: path.join(dir, 'kapak.png'), sec};
  } catch (e) {
    if (e instanceof PipelineError) throw e;
    throw new PipelineError('render', `Remotion render hatası: ${e.message}`);
  }
};
