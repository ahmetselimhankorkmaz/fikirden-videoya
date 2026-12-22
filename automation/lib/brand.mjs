// Marka kuralları + referans videolar (Claude'a sistem metni olarak gider) ve kural denetleyicileri (kodla zorlanır).

export const BRAND = `Türkçe, dikey, kısa eğitim videoları üretiyorsun. Konu: yapay zekayı GÜNLÜK HAYATTA ve İŞTE daha verimli kullanmak.
Hesap bir eğitim topluluğunun altyapısı: her video izleyiciye o gün deneyebileceği SOMUT bir beceri öğretir.
Konu yönü:
- "Claude'da/ChatGPT'de şu işi şöyle yapıyorsan yapay zekayı sıradan kullanıyorsun; doğrusu bu" (sıradan → usta kullanım).
- Gerçekten işe yarayan yeni bir yapay zeka aracı, özelliği ya da eklentisinin tanıtımı: ne işe yarar, nereden açılır, hangi işte kullanılır.
- Günlük bir işin (mail, sunum, ders çalışma, toplantı notu, araştırma, seyahat/alışveriş planı, Excel...) yapay zekayla baştan sona yapılışı.
- SOYUT konu YOK: politika/gizlilik haberi, model test/kıyas skoru, şirket haberi, söylenti analizi, felsefi tartışma tek başına konu olmaz; yalnız izleyiciye somut bir adım kazandırıyorsa yan bilgi olabilir.
Marka kuralları (sabit):
- Yapay zekayı abartma, gereksiz kötüleme yok. Amaç: nasıl verimli kullanılacağını öğretmek.
- Her iddia doğrulanabilir olmalı. Kaynaksız ya da tek bir sosyal medya paylaşımına dayanan iddia videoya girmez.
- Seslendirmede yalnız videonun KONUSU olan araç(lar)ın adı söylenebilir (ör. Claude Projeler videosunda "Claude"). Konu dışı marka sayma yok; genel anlatımda "yapay zeka" denir.
- Birinci tekil şahıs deneyim anlatımı ("yaşadım", "fark ettim", "denedim") YOK: bu sistemin gerçek bir deneyimi yok, uydurma deneyim yazma.
- Dil: Türkçe, sade, samimi; "sen" diye hitap.`;

// Tutan videolardan çıkan kalıplar. Kendi hesabının verisiyle değiştir.
export const REFERENCES = `İşe yarayan video kalıpları:
1. Tanıdık problem + net "yapma, bunu yap" uyarısı + az bilinen tek bir özellik.
2. Günlük yaşanan sorun + iki somut çözüm + güvenilir kaynak atfı.
3. Kimlik sorusuyla açılış + iki kişinin karşılaştırması + net vaat.`;

export const VIDEO_TYPES = {
  'Siradan-Usta': 'Sıradan → Usta: "X\'te şu işi şöyle yapıyorsan sıradan kullanıyorsun" + doğru yöntem adım adım (önce/sonra). Kaydetme hedefli.',
  'Arac-Tanitim': 'Araç Tanıtımı: gerçekten işe yarayan yeni bir yapay zeka aracı/özelliği/eklentisi; ne yapar, nereden açılır, hangi günlük işte nasıl kullanılır. Ücret/erişim durumu doğru söylenir.',
  'Is-Akisi': 'İş Akışı: günlük bir iş (mail, sunum, ders, toplantı, araştırma, plan) yapay zekayla baştan sona 2-4 somut adımda; izleyici aynı gün uygular.',
};
export const TYPE_KEYS = Object.keys(VIDEO_TYPES);

export const CTA_TYPES = ['takip', 'kaydet-paylas', 'soru'];

const W = (alts) => new RegExp(String.raw`(?<![\p{L}\p{N}])(` + alts + String.raw`)(?![\p{L}])`, 'iu');
const TOOL_NAMES = W(String.raw`chat\s*gpt|gpt-?\d*|gemini|claude|klod|copilot|notebooklm|perplexity|openai|anthropic`);
const FIRST_PERSON = W('yaşadım|fark ettim|denedim|kullandım|gördüm|başıma geldi|test ettim|keşfettim|öğrendim|benim deneyimim');
export const MOODS = ['curious', 'serious', 'calm', 'softly', 'excited', 'confident', 'thoughtful', 'whispers', 'surprised'];
const MOOD = new RegExp(`^\\[(${MOODS.join('|')})\\]`, 'i');
const TAG = /\[([^\]]+)\]/g;

// Seslendirme metnini denetler; hata listesi döner (boşsa geçti).
// allowed: videonun konusu olan araç adları (ör. ['Claude']); yalnız bunlar seste geçebilir.
// Türkçe küçültmede "GEMINI" → "gemını" olur; marka adlarında ı/i ayrımını yok say.
const squash = (s) => s.toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').replace(/[\s-]+/g, '');
export const checkTts = (scenes, allowed = []) => {
  const ok = allowed.map(squash).flatMap((a) => (a.includes('claude') ? [a, 'klod', 'anthropic'] : a.includes('chatgpt') ? [a, 'openai', 'gpt'] : [a]));
  const isAllowed = (name) => {
    const n = squash(name);
    return ok.some((a) => a.includes(n) || n.includes(a));
  };
  const errors = [];
  scenes.forEach((s, i) => {
    const t = s.tts.trim();
    if (!MOOD.test(t)) errors.push(`Sahne ${i + 1}: seslendirme bir mood etiketiyle ([serious]/[calm]/...) başlamıyor.`);
    const spoken = t.replace(/\[[^\]]*\]/g, ' ');
    const tool = [...spoken.matchAll(new RegExp(TOOL_NAMES.source, 'giu'))].map((m) => m[0]).find((x) => !isAllowed(x));
    if (tool) errors.push(`Sahne ${i + 1}: seslendirmede konu dışı araç adı ("${tool}"). Seste yalnız konu araçları geçebilir (${allowed.join(', ') || 'yok'}); gerisi "yapay zeka".`);
    const fp = spoken.match(FIRST_PERSON);
    if (fp) errors.push(`Sahne ${i + 1}: uydurma birinci tekil deneyim ("${fp[0]}").`);
  });
  const all = scenes.map((s) => s.tts).join(' ');
  if (!/(?<![\p{L}])[A-ZÇĞİÖŞÜ]{3,}(?![\p{L}])/u.test(all.replace(/\[[^\]]*\]/g, ''))) errors.push('Hiç BÜYÜK HARF anahtar kelime yok.');
  const tags = [...all.matchAll(TAG)].map((m) => m[1].toLowerCase());
  const unknown = tags.filter((t) => !MOODS.includes(t) && t !== 'short pause');
  if (unknown.length) errors.push(`Bilinmeyen ses etiketleri: ${[...new Set(unknown)].join(', ')}. Yalnız ${MOODS.map((m) => `[${m}]`).join(' ')} ve [short pause].`);
  const pauses = tags.filter((t) => t === 'short pause').length;
  if (pauses > 3) errors.push(`${pauses} adet [short pause] var; en çok 3 (anlatım akıcı ve hızlı olmalı).`);
  if (new Set(tags.filter((t) => MOODS.includes(t))).size < 4) errors.push('En az 4 farklı duygu etiketi kullan (ses tekdüze kalmasın).');
  return errors;
};

// ElevenLabs'e gidecek son metin: sahneler paragraf, "Claude" kalırsa fonetik "Klod".
export const ttsText = (scenes) => scenes.map((s) => s.tts.trim().replace(/\bClaude/g, 'Klod')).join('\n\n');

// Etiketler çıkarılmış, sesli okunan kelimeler.
export const spokenWords = (tts) =>
  tts
    .replace(/\[[^\]]*\]/g, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => /[\p{L}\p{N}]/u.test(w));
