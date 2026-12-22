// 3) SESLENDİRME — ElevenLabs API. Ses kimliği config'de sabit; yoksa adla aranıp config'e yazılır.
// Kelime zamanları ElevenLabs'in karakter hizalamasından çıkarılır (Whisper gerekmez).
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {PipelineError, log, requireEnv, saveConfig, writeJson} from './core.mjs';
import {spokenWords} from './brand.mjs';

const API = 'https://api.elevenlabs.io';

const call = async (pathname, init = {}) => {
  const key = requireEnv('ELEVENLABS_API_KEY', '.env dosyasına ekle.');
  let res;
  try {
    res = await fetch(API + pathname, {...init, headers: {'xi-api-key': key, 'Content-Type': 'application/json', ...init.headers}});
  } catch (e) {
    throw new PipelineError('ses', `ElevenLabs'e ulaşılamadı: ${e.message}`);
  }
  if (!res.ok) {
    const body = await res.text();
    let msg = body.slice(0, 400);
    try {
      const d = JSON.parse(body).detail;
      msg = typeof d === 'string' ? d : `${d?.status ?? ''} ${d?.message ?? msg}`;
    } catch {}
    throw new PipelineError('ses', `ElevenLabs HTTP ${res.status}: ${msg}`);
  }
  return res.json();
};

export const resolveVoice = async (cfg) => {
  if (cfg.elevenlabs.voiceId) return cfg.elevenlabs.voiceId;
  const name = cfg.elevenlabs.voiceName;
  if (!name) throw new PipelineError('ses', 'config.json: elevenlabs.voiceId ya da voiceName doldurulmalı.');
  const d = await call(`/v1/shared-voices?search=${encodeURIComponent(name.split(' - ')[0])}&page_size=30`);
  const hit = (d.voices ?? []).find((v) => v.name === name);
  if (!hit) throw new PipelineError('ses', `"${name}" adlı ses kütüphanede bulunamadı.`);
  cfg.elevenlabs.voiceId = hit.voice_id;
  cfg.elevenlabs.voicePublicOwnerId = hit.public_owner_id;
  saveConfig(cfg);
  log.info('ses', `Ses kimliği bulundu ve config'e yazıldı: ${hit.voice_id}`);
  return hit.voice_id;
};

// Karakter hizalamasından kelime zamanları; [etiket] içleri atlanır.
const wordsFromAlignment = (al) => {
  const words = [];
  let cur = null;
  let inTag = false;
  for (let i = 0; i < al.characters.length; i++) {
    const ch = al.characters[i];
    if (ch === '[') inTag = true;
    if (inTag) {
      if (ch === ']') inTag = false;
      if (cur) (words.push(cur), (cur = null));
      continue;
    }
    if (/\s/.test(ch)) {
      if (cur) (words.push(cur), (cur = null));
      continue;
    }
    if (!cur) cur = {w: '', s: al.character_start_times_seconds[i], e: 0};
    cur.w += ch;
    cur.e = al.character_end_times_seconds[i];
  }
  if (cur) words.push(cur);
  return words.filter((w) => /[\p{L}\p{N}]/u.test(w.w));
};

export const synthesize = async (cfg, plan, text, dir) => {
  const voiceId = await resolveVoice(cfg);
  const d = await call(`/v1/text-to-speech/${voiceId}/with-timestamps?output_format=${cfg.elevenlabs.outputFormat}`, {
    method: 'POST',
    body: JSON.stringify({text, model_id: cfg.elevenlabs.modelId, ...(cfg.elevenlabs.voiceSettings ? {voice_settings: cfg.elevenlabs.voiceSettings} : {})}),
  });
  if (!d.audio_base64) throw new PipelineError('ses', 'ElevenLabs ses verisi döndürmedi.');
  const mp3 = path.join(dir, 'seslendirme.mp3');
  fs.writeFileSync(mp3, Buffer.from(d.audio_base64, 'base64'));
  writeJson(path.join(dir, 'hizalama.json'), d.alignment ?? null);

  // Senaryodaki kelimelerle eşle: sahne başına kelime sayısı → sahne sınırları.
  const expected = plan.sahneler.map((s) => spokenWords(s.tts));
  const flat = expected.flat();
  let words = d.alignment ? wordsFromAlignment(d.alignment) : [];
  const duration = words.length ? words[words.length - 1].e : 0;
  if (words.length !== flat.length) {
    log.warn('ses', `Hizalama ${words.length} kelime, senaryo ${flat.length} kelime; zamanlar orantılı dağıtılıyor.`);
    const end = duration || flat.length / 2.1;
    const chars = flat.map((w) => w.length + 2);
    const sum = chars.reduce((a, b) => a + b, 0);
    let t = 0;
    words = flat.map((w, i) => {
      const s = t;
      t += (chars[i] / sum) * end;
      return {w, s, e: t};
    });
  } else {
    words = words.map((w, i) => ({...w, w: flat[i]})); // ekrandaki yazım senaryodan (Klod değil Claude)
  }
  // Süre sığdırma: ses hedefi aşarsa perdeyi koruyarak (atempo) en çok %5 hızlandır (tempo anlaşılır kalsın), zamanları ölçekle.
  let sec = words[words.length - 1].e;
  const target = cfg.video.maxSec - 1.2; // video = ses + ~1 sn kuyruk
  const ratio = sec / target;
  if (ratio > 1 && ratio <= 1.05) {
    const raw = path.join(dir, 'seslendirme-ham.mp3');
    fs.renameSync(mp3, raw);
    try {
      execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', raw, '-filter:a', `atempo=${ratio.toFixed(4)}`, '-c:a', 'libmp3lame', '-b:a', '192k', mp3]);
    } catch (e) {
      throw new PipelineError('ses', `ffmpeg hızlandırma başarısız: ${e.message}`);
    }
    words = words.map((w) => ({...w, s: w.s / ratio, e: w.e / ratio}));
    log.info('ses', `Ses ${sec.toFixed(2)} sn → %${((ratio - 1) * 100).toFixed(1)} hızlandırıldı (${(sec / ratio).toFixed(2)} sn). Ham: seslendirme-ham.mp3`);
    sec /= ratio;
  }
  let k = 0;
  const sceneWords = expected.map((ws) => ws.map(() => words[k++]));
  writeJson(path.join(dir, 'kelimeler.json'), sceneWords);
  log.info('ses', `seslendirme.mp3 kaydedildi (${sec.toFixed(2)} sn, ${words.length} kelime, model ${cfg.elevenlabs.modelId}).`);
  return {mp3, sec, sceneWords};
};
