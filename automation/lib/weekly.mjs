// HAFTALIK FİKİR ARAŞTIRMASI → 4 fikir → kullanıcı onayı → üretim.
// 1) Takip listesindeki üreticilerin son 7 günü (YouTube RSS: başlık, tarih, izlenme, açıklama; LLM'siz, güvenilir veri).
// 2) Derin web araştırması: haber siteleri, sosyal medya tartışmaları ve yorumlar (son 7 gün).
// 3) Aday fikirler → 25 puanlık kart → doğrulama/eleme → tür dengeli 4 fikir.
// Çıktı: automation/haftalik/<tarih>/{fikirler.json, fikirler.md, uretici-videolari.json, arastirma-*.md}. ÜRETİM YAPMAZ.
// Kural: üreticilerin içeriği KOPYALANMAZ; yalnız konu/trend sinyalidir. Metin bizim, iddialar bağımsız kaynakla doğrulanır.
import fs from 'node:fs';
import path from 'node:path';
import {z} from 'zod';
import {research, structured} from './claude.mjs';
import {BRAND, REFERENCES, TYPE_KEYS, VIDEO_TYPES} from './brand.mjs';
import {PipelineError, log, readJson, rel, writeJson} from './core.mjs';

const DAY = 86_400_000;
const decode = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const tag = (xml, t) => xml.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`))?.[1]?.trim() ?? '';

export const weekDir = (cfg, date) => rel(cfg.paths.weekly ?? 'automation/haftalik', date);
export const latestWeek = (cfg) => {
  const root = rel(cfg.paths.weekly ?? 'automation/haftalik');
  if (!fs.existsSync(root)) return null;
  const dirs = fs.readdirSync(root).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
  return dirs.length ? dirs[dirs.length - 1] : null;
};

// YouTube kanalının son 7 gündeki videoları (RSS, ~son 15 video).
export const youtubeWeek = async (acc, since) => {
  let xml;
  try {
    const res = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${acc.id}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    xml = await res.text();
  } catch (e) {
    log.warn('uretici', `${acc.ad}: RSS okunamadı (${e.message}), atlandı.`);
    return [];
  }
  return xml.split('<entry>').slice(1).map((e) => ({
    kanal: acc.ad,
    dil: acc.dil,
    baslik: decode(tag(e, 'title')),
    url: e.match(/<link rel="alternate" href="([^"]+)"/)?.[1] ?? '',
    tarih: tag(e, 'published'),
    izlenme: Number(e.match(/views="(\d+)"/)?.[1] ?? 0),
    aciklama: decode(tag(e, 'media:description')).replace(/\s+/g, ' ').slice(0, 280),
  })).filter((v) => Date.parse(v.tarih) >= since);
};

const Idea = z.object({
  baslik: z.string().describe('Kısa Türkçe konu başlığı'),
  ozet: z.string().describe('2-3 cümle: ne, neden önemli, izleyici ne öğrenir'),
  tur: z.enum(TYPE_KEYS),
  kanca: z.string().describe('İlk 3 saniyede söylenecek sert cümle (en çok 12 kelime, doğrulanabilir); tercihen "şunu böyle yapıyorsan sıradan kullanıyorsun" ya da "bu aracı bilmiyorsan..." çerçevesi'),
  araclar: z.array(z.string()).describe('Videonun KONUSU olan araç/özellik adları (ör. ["Claude"], ["ChatGPT"], ["NotebookLM"]); seslendirmede yalnız bunlar söylenebilir. Genel konuysa boş.'),
  adimlar: z.array(z.string()).describe('İzleyicinin videodan sonra aynı gün uygulayacağı 2-4 somut adım (hangi menü/buton, ne yazacak, hangi işte). Somut adım yoksa boş bırak (fikir elenir).'),
  erisim: z.string().describe('Kim kullanabilir: ücretsiz mi, hangi plan, Türkiye\'de açık mı, web/mobil (kaynakla). Bilinmiyorsa "doğrulanamadı".'),
  ilham: z.object({
    tip: z.enum(['icerik-uretici', 'haber', 'sosyal-medya']),
    aciklama: z.string().describe('Bu fikri ne tetikledi: hangi üreticinin hangi videosu (izlenmesiyle) / hangi haber / hangi tartışma'),
    url: z.string(),
  }),
  nedenSimdi: z.string().describe('Neden şimdi: yeni çıktıysa tarihiyle; her zaman geçerli ipucuysa neden şimdi işe yarar / kimin işini çözer'),
  farkimiz: z.string().describe('İlham kaynağından farkımız: kendi açımız, Türk izleyiciye uyarlama; kopya değil'),
  kaynaklar: z.array(z.object({url: z.string(), baslik: z.string(), neyiDogruluyor: z.string()})).describe('İddiaları doğrulayan bağımsız kaynaklar (resmî doküman/güvenilir yayın öncelikli)'),
  puan: z.object({
    ilk3sn: z.number().int().describe('0-5'),
    fayda: z.number().int().describe('0-5 UYGULANABİLİR fayda: sıradan kullanıcı videodan sonra 5 dakikada aynı şeyi yapıp günlük işinde zaman kazanır mı? Haber/politika/model kıyası/yorum = en çok 1.'),
    ozgunluk: z.number().int().describe('0-5'),
    gorsel: z.number().int().describe('0-5'),
    dogrulanabilirlik: z.number().int().describe('0-5; 0 = kaynak yok / tek sosyal medya paylaşımı'),
  }),
  gundem: z.number().int().describe('0-5 ilgi: bu hafta konuşuluyor (yeni araç/özellik, üretici izlenmesi) YA DA insanların sürekli sorduğu/zorlandığı bir iş (her zaman geçerli güçlü ipucu da yüksek alabilir)'),
  tekrar: z.enum(['yok', 'kismen', 'ayni']).describe("İşlenmiş konularla ilişki: 'ayni' = aynı ders/mesaj (tekrar olur), 'kismen' = komşu ama açı/ders farklı, 'yok'"),
  benzedigiIslenenKonu: z.string().nullable().describe('Benzeyen işlenmiş konu ve farkı (tekrar yok ise null)'),
});
const Ideas = z.object({adaylar: z.array(Idea)});

const fmtViews = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : String(n));

// Kaldığı yerden devam: klasörde araştırma notu varsa yeniden aramaz (limit/zaman tasarrufu).
// URL'ler <ad>.urls.json'dan; yoksa (eski çalıştırma) notun içindeki URL'lerden.
const URL_RE = /https?:\/\/[^\s"'\\)\]<>`*]+/g;
const cached = (dir, name) => {
  const md = path.join(dir, `${name}.md`);
  if (!fs.existsSync(md)) return null;
  const text = fs.readFileSync(md, 'utf8').trim();
  if (!text) return null;
  const uf = path.join(dir, `${name}.urls.json`);
  const list = fs.existsSync(uf) ? readJson(uf, []) : [...text.matchAll(URL_RE)].map((m) => m[0].replace(/[.,;]+$/, ''));
  log.info('haftalik', `${name}.md hazır, yeniden aranmadı (${list.length} URL).`);
  return {text, urls: new Map(list.map((u) => [u, '']))};
};
const save = (dir, name, r) => {
  fs.writeFileSync(path.join(dir, `${name}.md`), r.text + '\n');
  writeJson(path.join(dir, `${name}.urls.json`), [...r.urls.keys()]);
  return r;
};

// opts.resume: en son hafta klasöründen (tarihiyle) devam et.
export const runWeekly = async (cfg, opts = {}) => {
  const last = opts.resume ? latestWeek(cfg) : null;
  const today = last ?? new Date().toISOString().slice(0, 10);
  const dir = weekDir(cfg, today);
  const since = Date.parse(today) + DAY - 7 * DAY;
  if (last) log.info('haftalik', `Devam: ${today} klasörü kullanılıyor.`);
  fs.mkdirSync(dir, {recursive: true});
  const done = readJson(rel(cfg.paths.topics), []);
  const doneList = done.map((d) => `- ${d.konu}`).join('\n');

  // 1) Üreticiler
  const list = readJson(rel('automation', 'takip-listesi.json'), {hesaplar: []}).hesaplar.filter((a) => a.durum === 'aktif');
  if (!list.length) throw new PipelineError('haftalik', 'takip-listesi.json içinde "aktif" hesap yok (takip-listesi.ornek.json dosyasını kopyalayıp doldur).');
  const yt = list.filter((a) => a.platform === 'youtube');
  const other = list.filter((a) => a.platform !== 'youtube');
  const vf = path.join(dir, 'uretici-videolari.json');
  const videos = fs.existsSync(vf) ? readJson(vf, [])
    : (await Promise.all(yt.map((a) => youtubeWeek(a, since)))).flat().sort((a, b) => b.izlenme - a.izlenme);
  writeJson(vf, videos);
  log.info('haftalik', `${yt.length} YouTube hesabından son 7 günde ${videos.length} video.`);
  const videoLines = videos.slice(0, 40).map((v) => `- [${v.kanal}] "${v.baslik}" — ${fmtViews(v.izlenme)} izlenme, ${v.tarih.slice(0, 10)}, ${v.url}${v.aciklama ? ` — ${v.aciklama}` : ''}`).join('\n');

  // 2) Üreticilerin tuttuğu konuların derin araştırması + haber/sosyal medya/yorumlar
  const sys = `${BRAND}\n\nGörevin: haftalık Reels fikir araştırması. Bugün ${today}. Yalnız son 7 güne (${new Date(since).toISOString().slice(0, 10)} sonrası) odaklan.`;
  const creators = cached(dir, 'arastirma-ureticiler') ?? save(dir, 'arastirma-ureticiler', await research(cfg, sys,
    `Takip ettiğimiz yapay zeka içerik üreticilerinin son 7 gündeki videoları (izlenmeye göre):\n${videoLines || '(yok)'}
${other.length ? `\nInstagram/TikTok hesapları (doğrudan okunamaz; web aramasıyla son 7 günde ne paylaştıklarını/konuşulduklarını bul): ${other.map((a) => `${a.ad} (${a.platform}${a.id ? `: ${a.id}` : ''})`).join(', ')}` : ''}
YALNIZ PRATİK içeriklere bak: kullanım ipucu, "bunu böyle yapma, şöyle yap", yeni araç/özellik/eklenti tanıtımı, bir işi yapay zekayla baştan sona yapma (mail, sunum, ders, araştırma, Excel, toplantı, plan). Haber/dedikodu/model kıyası/şirket olayı videolarını atla.
1) Hangi pratik konular/kancalar öne çıktı (en çok izlenenler, tekrar eden temalar)? Neden tuttuğunu tahmin et.
2) En güçlü 6 pratik konunun her biri için: izleyicinin uygulayacağı adımlar (hangi menü/buton, ne yazacak), kim kullanabilir (ücretsiz/ücretli, Türkiye'de açık mı), ve iddiayı BAĞIMSIZ kaynakla doğrula (resmî yardım sayfası, sürüm notu, güvenilir yayın). Doğrulanamayanı "doğrulanamadı" diye işaretle.
3) Türk izleyicinin günlük işine nasıl uyarlanır (öğrenci, çalışan, küçük işletme)?
Üreticinin metnini/anlatımını kopyalama; yalnız konu ve gerekçe çıkar.`,
    {maxSearches: cfg.claude.weeklyMaxSearches ?? 20, step: 'uretici-arastirma'}));

  const news = cached(dir, 'arastirma-pratik') ?? save(dir, 'arastirma-pratik', await research(cfg, sys,
    `Günlük hayatta ve işte yapay zekayı DAHA VERİMLİ kullanmayı öğreten konuları DERİN tara (son 7 gün öncelikli; her zaman geçerli güçlü bir kullanım ipucu da olur):
A) YENİ ve GERÇEKTEN İŞE YARAYAN araç/özellik/eklenti: resmî sürüm notları ve yardım sayfaları (OpenAI, Anthropic/Claude, Google Gemini/NotebookLM, Microsoft Copilot, Perplexity), Chrome eklentileri, telefon uygulamaları. Her biri için: ne yapar, nereden açılır, ücretsiz mi/hangi plan, Türkiye'de/Türkçe çalışıyor mu, hangi günlük işte zaman kazandırır.
B) SIRADAN vs USTA kullanım: Reddit (r/ChatGPT, r/ClaudeAI, r/GeminiAI, r/productivity, r/PromptEngineering), X, Ekşi Sözlük'te insanların "bunu yıllardır yanlış yapıyormuşum", "keşke önce bilseydim", "workflow / how I use" paylaşımları ve en çok beğenilen yorumlar. Hangi yaygın kullanım verimsiz, doğrusu ne (somut adım + örnek komut)?
C) GÜNLÜK İŞ AKIŞLARI: mail, sunum, ders çalışma/sınav, toplantı notu, araştırma/kaynak bulma, Excel/tablo, CV/iş başvurusu, seyahat/alışveriş planı, küçük işletme (müşteri mesajı, ürün açıklaması). Yapay zekayla 2-4 adımda nasıl yapılır?
SOYUT konuları ATLA: politika/gizlilik haberi, model test/kıyas skoru, şirket haberi, söylenti, "yapay zeka nereye gidiyor" yorumu.
Her bulgu için: ne, izleyicinin uygulayacağı adımlar, erişim (ücret/plan/Türkiye), kaynak URL'leri (resmî doküman öncelikli), varsa tarih. En az 12 bulgu (A, B, C'den en az 3'er).
Şu konular işlendi, tekrar önerme:\n${doneList}`,
    {maxSearches: cfg.claude.weeklyMaxSearches ?? 20, step: 'pratik-arastirma'}));

  // 3) Aday fikirler
  const af = path.join(dir, 'adaylar.json');
  const {adaylar} = fs.existsSync(af) ? readJson(af) : await structured(cfg, 'haftalik-fikir',
    `${BRAND}\n\n${REFERENCES}\n\nVideo türleri:\n${Object.values(VIDEO_TYPES).join('\n')}`,
    `Aşağıdaki iki araştırmadan bu haftanın Reels için 8 aday fikrini çıkar ve puanla (her ölçüt 0-5) + gündem puanı.
- AMAÇ: eğitim topluluğu kuruyoruz. Her fikir izleyiciye o gün uygulayacağı SOMUT bir beceri öğretmeli (adimlar alanı 2-4 madde: hangi menü/buton, ne yazacak). Somut adımı olmayan fikir ÇIKARMA.
- İyi örnek çerçeveler: "Claude'da uzun dosyayı her seferinde yüklüyorsan sıradan kullanıyorsun → Projeler'e koy"; "Şu ücretsiz eklentiyi bilmiyorsan YouTube videosunu boşuna izliyorsun"; "Sunumu 10 dakikada hazırlamanın 3 adımı".
- KÖTÜ (çıkarma): politika/gizlilik haberi, model test skoru, şirket haberi, söylenti analizi, genel yorum. Bunlar fayda puanında en çok 1 alır.
- Öncelik: üreticilerde yüksek izlenme almış ya da yorumlarda çok sorulan PRATİK konular; yeni ve gerçekten işe yarayan araç/özellik.
- Üreticiden gelen fikirde ilham alanına videoyu (url, izlenme) yaz; farkimiz alanında kendi açımızı anlat. Metin/anlatım kopyası YOK.
- Kanca: sert, "bunu kaçırmamalıyım" hissi; ama iddia doğrulanabilir (abartı/uydurma yok).
- Kaynak URL'lerini YALNIZ araştırma notlarında geçenlerden seç, uydurma. Tek bir sosyal medya paylaşımı tek başına kaynak değildir.
- Tür dağılımı: her türden (${TYPE_KEYS.join(', ')}) en az iki aday olsun.
- araclar: konu bir araca/özelliğe bağlıysa adını yaz (seslendirmede söylenebilecek tek adlar bunlar). erisim: ücret/plan/Türkiye durumu, kaynaktan.
İşlenmiş konular (her aday için tekrar alanını doldur; yalnız aynı dersi veren 'ayni' sayılır ve elenir, komşu konu 'kismen'):\n${doneList}

ÜRETİCİ ARAŞTIRMASI:\n${creators.text}\n\nGÜNDEM ARAŞTIRMASI:\n${news.text}`,
    Ideas);
  writeJson(af, {adaylar});

  const seen = new Set([...creators.urls.keys(), ...news.urls.keys(), ...videos.map((v) => v.url)]);
  const scored = adaylar
    .map((c) => {
      const kaynaklar = c.kaynaklar.filter((k) => seen.has(k.url));
      const p = c.puan;
      return {...c, kaynaklar, toplam: p.ilk3sn + p.fayda + p.ozgunluk + p.gorsel + p.dogrulanabilirlik + c.gundem};
    })
    .filter((c) => {
      const why =
        c.puan.dogrulanabilirlik === 0 ? 'doğrulanabilirlik 0'
        : c.kaynaklar.length === 0 ? 'aramada görülen kaynak yok'
        : c.tekrar === 'ayni' ? `işlenen konunun tekrarı (${c.benzedigiIslenenKonu})`
        : (c.adimlar?.length ?? 0) < 2 ? 'somut uygulama adımı yok (soyut)'
        : c.puan.fayda < 4 ? `uygulanabilir fayda düşük (${c.puan.fayda}/5)`
        : null;
      if (why) log.info('haftalik', `Elendi: "${c.baslik}" — ${why}`);
      return !why;
    })
    .sort((a, b) => b.toplam - a.toplam);
  if (scored.length < 4) throw new PipelineError('haftalik', `Elemeden sonra ${scored.length} uygun fikir kaldı (4 gerekli). Araştırma notları: ${path.relative(rel(), dir)}`);

  // Tür dengesi: her türün en iyisi önce, kalan yerler toplam puana göre.
  const picked = [];
  for (const t of Object.keys(VIDEO_TYPES)) {
    const best = scored.find((c) => c.tur === t && !picked.includes(c));
    if (best) picked.push(best);
  }
  for (const c of scored) if (picked.length < 4 && !picked.includes(c)) picked.push(c);
  const ideas = picked.slice(0, 4).sort((a, b) => b.toplam - a.toplam).map((c, i) => ({no: i + 1, durum: 'onay-bekliyor', ...c}));
  const yedek = scored.filter((c) => !picked.includes(c)).slice(0, 3);

  writeJson(path.join(dir, 'fikirler.json'), {tarih: today, durum: 'onay-bekliyor', fikirler: ideas, yedek});
  fs.writeFileSync(path.join(dir, 'fikirler.md'), renderMd(today, ideas, yedek, videos));
  log.info('haftalik', `4 fikir hazır, onay bekliyor: ${path.relative(rel(), path.join(dir, 'fikirler.md'))}`);
  for (const f of ideas) log.info('haftalik', `${f.no}. [${f.tur}] ${f.baslik} (${f.toplam}/30)`);
  return {dir, ideas};
};

const renderMd = (date, ideas, yedek, videos) => {
  const top = videos.slice(0, 8).map((v) => `- **${v.kanal}**: "${v.baslik}" (${fmtViews(v.izlenme)}) ${v.url}`).join('\n');
  const one = (f) => `## ${f.no}. ${f.baslik}  \`${f.tur}\` · ${f.toplam}/30

**Kanca:** "${f.kanca}"

${f.ozet}

- **İlham (${f.ilham.tip}):** ${f.ilham.aciklama} — ${f.ilham.url}
- **İzleyici ne yapacak:**
${(f.adimlar ?? []).map((a, i) => `  ${i + 1}. ${a}`).join('\n')}
- **Erişim:** ${f.erisim ?? '-'}${f.araclar?.length ? ` · seste adı geçecek: ${f.araclar.join(', ')}` : ''}
- **Neden şimdi:** ${f.nedenSimdi}
- **Farkımız:** ${f.farkimiz}
${f.tekrar === 'kismen' ? `- **İşlenmiş konuya yakınlık:** ${f.benzedigiIslenenKonu}
` : ''}- **Puan:** ilk 3 sn ${f.puan.ilk3sn} · fayda ${f.puan.fayda} · özgünlük ${f.puan.ozgunluk} · görsel ${f.puan.gorsel} · doğrulanabilirlik ${f.puan.dogrulanabilirlik} · gündem ${f.gundem}
- **Kaynaklar:**
${f.kaynaklar.map((k) => `  - ${k.baslik} — ${k.url} (${k.neyiDogruluyor})`).join('\n')}
`;
  return `# Haftanın fikirleri — ${date}

Durum: **onay bekliyor**. Onayladıklarını \`automation/haftalik/${date}/onay.json\` dosyasına yaz: \`{"onaylanan": [1, 3]}\` ve \`npm run uret\` ile üretilir.

### Bu hafta üreticilerde en çok izlenenler
${top || '(veri yok)'}

${ideas.map(one).join('\n')}
### Yedek fikirler
${yedek.map((c) => `- [${c.tur}] ${c.baslik} (${c.toplam}/30) — ${c.kanca}`).join('\n') || '(yok)'}
`;
};

// EK FİKİR (`npm run haftalik -- --ek`): en son haftada onaylanmayan yer için TAZE araştırma.
// O haftanın tüm adayları (onaylanan, reddedilen, yedek) hariç tutulur; 3 yeni fikir → ek-fikirler.md|json.
// Kaldığı yerden devam: ek-arastirma.md / ek-adaylar.json varsa yeniden üretilmez.
// opts.not: kullanıcının yön notu (ör. "genel kitleye hitap eden, ücretsiz planda işe yarayan ayar ipucu").
// Her çalıştırma yeni önek alır (ek, ek2, ek3...); önceki ek turların adayları da hariç tutulur.
export const runExtra = async (cfg, opts = {}) => {
  const today = latestWeek(cfg);
  if (!today) throw new PipelineError('haftalik', 'Hafta klasörü yok; önce `npm run haftalik`.');
  const dir = weekDir(cfg, today);
  const prefixes = ['ek', ...Array.from({length: 20}, (_, i) => `ek${i + 2}`)];
  const pre = opts.resume ? [...prefixes].reverse().find((p) => fs.existsSync(path.join(dir, `${p}-arastirma.md`))) ?? 'ek'
    : prefixes.find((p) => !fs.existsSync(path.join(dir, `${p}-fikirler.json`)));
  const prevFiles = ['adaylar.json', ...prefixes.filter((p) => p !== pre).map((p) => `${p}-adaylar.json`)];
  const prev = prevFiles.flatMap((f) => readJson(path.join(dir, f), {adaylar: []}).adaylar);
  const yon = opts.not ? `
KULLANICININ YÖN NOTU (en önemli ölçüt, buna uymayanı önerme): ${opts.not}` : '';
  const onay = readJson(path.join(dir, 'onay.json'), {});
  const done = readJson(rel(cfg.paths.topics), []);
  const exclude = [...done.map((d) => d.konu), ...prev.map((c) => c.baslik)].map((k) => `- ${k}`).join('\n');
  log.info('haftalik', `Ek fikir araştırması (${pre}): ${today} (${prev.length} aday hariç)${opts.not ? `, yön: ${opts.not}` : ''}.`);
  const sys = `${BRAND}\n\nGörevin: bu haftanın Reels listesine EK fikir araştırması. Bugün ${new Date().toISOString().slice(0, 10)}.`;

  const notes = cached(dir, `${pre}-arastirma`) ?? save(dir, `${pre}-arastirma`, await research(cfg, sys,
    `Bu haftanın ilk araştırmasından çıkan fikirler beğenilmedi ya da kullanıldı; TAMAMEN FARKLI konular bul.
Odak: izleyicinin o gün uygulayacağı SOMUT yapay zeka kullanım becerisi.${yon}
A) Son 2-3 haftada çıkmış, gerçekten işe yarayan araç/özellik (resmî sürüm notu/yardım sayfası: ChatGPT, Claude, Gemini, NotebookLM, Copilot, Perplexity, telefon uygulamaları, Chrome eklentileri).
B) Reddit (r/ChatGPT, r/ClaudeAI, r/GeminiAI, r/productivity), X, Ekşi Sözlük'te çok beğenilen "keşke önce bilseydim / bunu yanlış yapıyormuşum" kullanım ipuçları.
C) Türk izleyicinin günlük işi: öğrenci (ödev, sınav, not), çalışan (mail, rapor, Excel), küçük işletme (müşteri mesajı, sosyal medya, fatura/teklif), günlük hayat (alışveriş, seyahat, resmî işlem).
Haber/politika/model kıyası/şirket olayı ATLA.
Her bulgu: ne, adımlar (menü/buton, ne yazılacak), erişim (ücret/plan/Türkiye), kaynak URL'leri (resmî öncelikli), tarih. En az 9 bulgu (A, B, C'den en az 3'er).
Şu konular HARİÇ (işlenmiş ya da bu hafta zaten değerlendirildi):\n${exclude}`,
    {maxSearches: cfg.claude.weeklyMaxSearches ?? 20, step: 'ek-arastirma'}));

  const af = path.join(dir, `${pre}-adaylar.json`);
  const {adaylar} = fs.existsSync(af) ? readJson(af) : await structured(cfg, 'haftalik-fikir',
    `${BRAND}\n\n${REFERENCES}\n\nVideo türleri:\n${Object.values(VIDEO_TYPES).join('\n')}`,
    `Aşağıdaki araştırmadan 6 aday Reels fikri çıkar ve puanla (her ölçüt 0-5) + gündem puanı.
- Her fikir o gün uygulanacak SOMUT beceri öğretir (adimlar 2-4 madde). Somut adımı olmayanı çıkarma.
- KÖTÜ: politika/gizlilik haberi, model skoru, şirket haberi, genel yorum.
- Kanca sert ama doğrulanabilir. Kaynak URL'leri YALNIZ notlarda geçenlerden.
- Tür çeşitliliği: ${TYPE_KEYS.join(', ')} türlerinden en az birer aday.
${yon}
- Bu konuların tekrarı olmasın (aynı ders = 'ayni'):\n${exclude}
${onay.not ? `\nKullanıcı notu: ${onay.not}` : ''}

ARAŞTIRMA:\n${notes.text}`,
    Ideas);
  writeJson(af, {adaylar});

  const seen = new Set(notes.urls.keys());
  const scored = adaylar
    .map((c) => ({...c, kaynaklar: c.kaynaklar.filter((k) => seen.has(k.url)), toplam: Object.values(c.puan).reduce((a, b) => a + b, 0) + c.gundem}))
    .filter((c) => {
      const why = c.puan.dogrulanabilirlik === 0 ? 'doğrulanabilirlik 0'
        : c.kaynaklar.length === 0 ? 'aramada görülen kaynak yok'
        : c.tekrar === 'ayni' ? `tekrar (${c.benzedigiIslenenKonu})`
        : (c.adimlar?.length ?? 0) < 2 ? 'somut adım yok'
        : c.puan.fayda < 4 ? `fayda düşük (${c.puan.fayda}/5)` : null;
      if (why) log.info('haftalik', `Elendi: "${c.baslik}" — ${why}`);
      return !why;
    })
    .sort((a, b) => b.toplam - a.toplam);
  if (!scored.length) throw new PipelineError('haftalik', `Ek araştırmada uygun fikir kalmadı. Notlar: ${path.relative(rel(), dir)}`);
  const ideas = scored.slice(0, 3).map((c, i) => ({no: `${pre.toUpperCase()}-${i + 1}`, durum: 'onay-bekliyor', ...c}));
  writeJson(path.join(dir, `${pre}-fikirler.json`), {tarih: today, fikirler: ideas, yedek: scored.slice(3)});
  fs.writeFileSync(path.join(dir, `${pre}-fikirler.md`), renderMd(`${today} (${pre})`, ideas, scored.slice(3), []));
  for (const f of ideas) log.info('haftalik', `${f.no}. [${f.tur}] ${f.baslik} (${f.toplam}/30)`);
  return {dir, ideas};
};
