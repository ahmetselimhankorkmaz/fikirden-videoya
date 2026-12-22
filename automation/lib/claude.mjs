// LLM erişimi: Claude Code CLI headless modda (`claude -p`), kullanıcının Claude Code aboneliğiyle.
// API anahtarı KULLANILMAZ: alt sürecin ortamından ANTHROPIC_API_KEY / ANTHROPIC_AUTH_TOKEN silinir ve
// CLI'ın bildirdiği kimlik kaynağı "none" (abonelik girişi) değilse çağrı reddedilir — API faturasına sessiz geçiş yok.
// Prompt stdin'den gider; çıktı stream-json olarak okunur (sonuç + web araması URL'leri + limit olayları).
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {z} from 'zod';
import {PipelineError, log} from './core.mjs';

const resolveCli = (cfg) => {
  if (cfg.claude.cliPath) return cfg.claude.cliPath;
  if (process.platform === 'win32') {
    // npm shim'i (.cmd) shell olmadan başlatılamaz; doğrudan yerel exe'yi çalıştır.
    const exe = path.join(process.env.APPDATA ?? '', 'npm', 'node_modules', '@anthropic-ai', 'claude-code', 'bin', 'claude.exe');
    if (fs.existsSync(exe)) return exe;
  }
  return 'claude';
};

// Proje CLAUDE.md'si yüklenmesin diye boş bir çalışma klasörü.
const runDir = () => {
  const d = path.join(os.tmpdir(), 'fikirden-videoya-claude');
  fs.mkdirSync(d, {recursive: true});
  return d;
};

const fmtReset = (sec) => (sec ? new Date(sec * 1000).toLocaleString('tr-TR', {timeZone: 'Europe/Istanbul'}) : 'bilinmiyor');

const limitError = (step, info, text) =>
  new PipelineError(
    step,
    `Claude Code kullanım limiti doldu (${info?.rateLimitType ?? 'pencere bilinmiyor'}). Sıfırlanma: ${fmtReset(info?.resetsAt)}. API anahtarına geçilmedi; limit açılınca yeniden başlat.`,
    text,
    'kullanim-limiti',
  );

// Bir `claude -p` çağrısı. tools: açılacak yerleşik araçlar (boş = hiçbiri). schema: JSON Schema (yapılandırılmış çıktı).
// Uzun talimatlar (marka kuralları, skill metni) komut satırına değil stdin'e gider (Windows ~32K argüman sınırı).
const SHORT_SYSTEM = 'Kısa dikey videolar için içerik üreten bir yardımcısın. Mesajın başındaki <talimatlar> bölümüne kesinlikle uy.';
const runClaude = (cfg, step, {system, prompt, tools = [], schema = null}) =>
  new Promise((resolve, reject) => {
    const input = `<talimatlar>\n${system}\n</talimatlar>\n\n${prompt}`;
    const args = ['-p', '--output-format', 'stream-json', '--verbose', '--no-session-persistence', '--permission-prompts', 'none',
      '--model', cfg.claude.model, '--effort', cfg.claude.effort, '--system-prompt', SHORT_SYSTEM, '--tools', tools.join(',')];
    if (tools.length) args.push('--allowedTools', tools.join(','));
    if (schema) args.push('--json-schema', JSON.stringify(schema));

    const env = {...process.env};
    delete env.ANTHROPIC_API_KEY;
    delete env.ANTHROPIC_AUTH_TOKEN;
    let child;
    try {
      const cli = resolveCli(cfg);
      // cliPath bir .js/.mjs sarmalayıcıysa node ile çalıştır (test / özel kurulum için).
      child = /\.(m?js|cjs)$/.test(cli)
        ? spawn(process.execPath, [cli, ...args], {cwd: runDir(), env, windowsHide: true})
        : spawn(cli, args, {cwd: runDir(), env, windowsHide: true});
    } catch (e) {
      return reject(new PipelineError(step, `claude CLI başlatılamadı: ${e.message}. Claude Code kurulu ve girişli mi?`));
    }
    const timeout = setTimeout(() => {
      child.kill();
      reject(new PipelineError(step, `claude -p ${cfg.claude.timeoutMin} dakikada bitmedi, durduruldu.`));
    }, cfg.claude.timeoutMin * 60_000);

    let buf = '';
    let stderr = '';
    const urls = new Map();
    let result = null;
    let limit = null;
    let authSource = null;
    const onEvent = (d) => {
      if (d.type === 'system' && d.subtype === 'init') authSource = d.apiKeySource;
      if (d.type === 'rate_limit_event') {
        const info = d.rate_limit_info;
        if (info && info.status !== 'allowed' && info.status !== 'allowed_warning') limit = info;
        else if (info?.status === 'allowed_warning') log.warn(step, `Claude Code kullanım uyarısı (${info.rateLimitType}): limite yaklaşılıyor.`);
      }
      if (d.type === 'user' && Array.isArray(d.message?.content)) {
        for (const c of d.message.content) {
          if (c.type !== 'tool_result') continue;
          const text = typeof c.content === 'string' ? c.content : JSON.stringify(c.content);
          for (const m of text.matchAll(/https?:\/\/[^\s"'\\)\]<>]+/g)) urls.set(m[0].replace(/[.,;]+$/, ''), '');
        }
      }
      if (d.type === 'result') result = d;
    };
    child.stdout.on('data', (chunk) => {
      buf += chunk;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (!line) continue;
        try {
          onEvent(JSON.parse(line));
        } catch {
          stderr += `[ayrıştırılamayan satır] ${line.slice(0, 200)}\n`;
        }
      }
    });
    child.stderr.on('data', (c) => (stderr += c));
    child.on('error', (e) => {
      clearTimeout(timeout);
      reject(new PipelineError(step, `claude CLI çalıştırılamadı: ${e.message}. Claude Code kurulu ve PATH'te mi?`));
    });
    child.on('close', (code) => {
      clearTimeout(timeout);
      if (buf.trim()) try { onEvent(JSON.parse(buf.trim())); } catch {}
      const errText = `${result?.result ?? ''}\n${stderr}`.trim();
      if (authSource && authSource !== 'none') {
        return reject(new PipelineError(step, `claude CLI abonelik yerine "${authSource}" kimliğiyle çalıştı; ücretli API'ye geçmemek için durduruldu.`));
      }
      if (limit || (result?.is_error && (result.api_error_status === 429 || /usage limit|rate limit|limit reached|hit your limit/i.test(errText)))) {
        return reject(limitError(step, limit, errText));
      }
      if (!result) return reject(new PipelineError(step, `claude -p sonuç döndürmedi (çıkış kodu ${code}).`, stderr.slice(0, 4000)));
      if (/not logged in|please run \/login|invalid api key|authentication/i.test(errText) && result.is_error) {
        return reject(new PipelineError(step, 'Claude Code bu makinede girişli değil. Terminalde `claude` açıp /login yap.', errText));
      }
      if (result.is_error || result.subtype !== 'success') {
        return reject(new PipelineError(step, `claude -p hata döndürdü (${result.subtype}${result.api_error_status ? `, HTTP ${result.api_error_status}` : ''}).`, errText.slice(0, 4000)));
      }
      resolve({result, urls});
    });
    child.stdin.end(input);
  });

// Web araması açık araştırma çağrısı. Dönüş: düz metin notlar + araç sonuçlarında gerçekten görülen URL'ler.
export const research = async (cfg, system, prompt, {maxSearches = cfg.claude.maxSearches, step = 'arastirma'} = {}) => {
  const {result, urls} = await runClaude(cfg, step, {
    system,
    prompt: `${prompt}\n\nEn çok ${maxSearches} web araması yap. Her iddianın yanına kaynağının tam URL'sini yaz.`,
    tools: ['WebSearch', 'WebFetch'],
  });
  const text = result.result ?? '';
  if (!text.trim()) throw new PipelineError('arastirma', 'Araştırma çağrısı metin döndürmedi.');
  if (!urls.size) throw new PipelineError('arastirma', 'Araştırmada hiç web sonucu görülmedi (WebSearch çalışmadı mı?).', text.slice(0, 4000));
  log.info(step, `${urls.size} kaynak URL görüldü.`);
  return {text, urls};
};

// Zod şemasına bağlı JSON çıktı: CLI'ın --json-schema seçeneği + istemci tarafında zod doğrulaması.
export const structured = async (cfg, step, system, prompt, schema) => {
  // CLI'ın doğrulayıcısı 2020-12 meta şemasını tanımıyor → draft-7 üret, $schema satırını çıkar.
  const {$schema, ...jsonSchema} = z.toJSONSchema(schema, {target: 'draft-7'});
  const {result} = await runClaude(cfg, step, {system, prompt, schema: jsonSchema});
  let data = result.structured_output;
  if (data == null) {
    try {
      data = JSON.parse(String(result.result ?? '').replace(/^```(?:json)?\s*|\s*```$/g, ''));
    } catch {
      throw new PipelineError(step, 'Claude çıktısı JSON olarak ayrıştırılamadı.', String(result.result ?? '').slice(0, 4000));
    }
  }
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new PipelineError(step, `Claude çıktısı şemaya uymadı: ${parsed.error.issues.slice(0, 5).map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
  return parsed.data;
};
