// Ortak altyapı: proje kökü, config, .env okuma, log, hata tipi, dosya yardımcıları.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const rel = (...p) => path.join(ROOT, ...p);

export const loadConfig = () => JSON.parse(fs.readFileSync(rel('automation', 'config.json'), 'utf8'));
export const saveConfig = (cfg) => fs.writeFileSync(rel('automation', 'config.json'), JSON.stringify(cfg, null, 2) + '\n');

// .env dosyasından anahtar okur (process.env önceliklidir). Değerler asla loglanmaz.
export const loadEnv = () => {
  for (const name of ['.env']) {
    const file = rel(name);
    if (!fs.existsSync(file)) continue;
    for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (!m || line.trim().startsWith('#')) continue;
      const v = m[2].replace(/^["']|["']$/g, '').trim();
      if (v && !process.env[m[1]]) process.env[m[1]] = v;
    }
  }
};

export const requireEnv = (name, hint) => {
  const v = process.env[name];
  if (!v) throw new PipelineError('env', `${name} tanımlı değil. ${hint ?? ''}`.trim());
  return v;
};

// Adım + insan okunur mesaj taşıyan hata. Pipeline bunu yakalayınca durur ve log bırakır.
export class PipelineError extends Error {
  constructor(step, message, detail, kind = 'hata') {
    super(message);
    this.step = step;
    this.detail = detail;
    this.kind = kind; // 'hata' | 'kullanim-limiti'
  }
}

// Hata → log + automation/logs/DURDU.txt (adım, tür, mesaj).
export const reportStop = (cfg, e, logFile) => {
  const step = e instanceof PipelineError ? e.step : 'beklenmeyen';
  const kind = e instanceof PipelineError ? e.kind : 'hata';
  log.error(step, e.message);
  if (e.detail) log.error(step, `Ayrıntı:\n${String(e.detail).slice(0, 4000)}`);
  if (!(e instanceof PipelineError)) log.error(step, e.stack ?? '');
  const stopFile = rel(cfg.paths.logs, 'DURDU.txt');
  fs.mkdirSync(path.dirname(stopFile), {recursive: true});
  fs.writeFileSync(stopFile, [
    `Zaman: ${new Date().toISOString()}`,
    `Adım: ${step}`,
    `Tür: ${kind === 'kullanim-limiti' ? 'Claude Code KULLANIM LİMİTİ' : 'hata'}`,
    `Hata: ${e.message}`,
    `Log: ${logFile}`,
  ].join('\n') + '\n');
  log.error('pipeline', `Durdu (${kind}). Ayrıntı: ${stopFile}`);
  return stopFile;
};

let logFile = null;
export const initLog = (cfg) => {
  const dir = rel(cfg.paths.logs);
  fs.mkdirSync(dir, {recursive: true});
  logFile = path.join(dir, `${new Date().toISOString().slice(0, 10)}.log`);
  return logFile;
};
const write = (level, step, msg) => {
  const line = `${new Date().toISOString()} [${level}] [${step}] ${msg}`;
  (level === 'HATA' ? console.error : console.log)(line);
  if (logFile) fs.appendFileSync(logFile, line + '\n');
};
export const log = {
  info: (step, msg) => write('BİLGİ', step, msg),
  warn: (step, msg) => write('UYARI', step, msg),
  error: (step, msg) => write('HATA', step, msg),
};

export const readJson = (file, fallback) => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : fallback);
export const writeJson = (file, data) => {
  fs.mkdirSync(path.dirname(file), {recursive: true});
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
};

export const slug = (s) =>
  s
    .toLocaleLowerCase('tr-TR')
    .replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
