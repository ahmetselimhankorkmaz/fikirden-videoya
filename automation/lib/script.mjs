// 2) SENARYO + ELEVENLABS METNİ + PLAN (KURGU) LİSTESİ. Çıktılar: senaryo.md, elevenlabs-metni.txt, plan.json.
// Kurgu kelimeye bağlıdır: her plan seslendirmedeki bir kelimede başlar; render bu kelimenin zamanında keser.
import fs from 'node:fs';
import path from 'node:path';
import {z} from 'zod';
import {structured} from './claude.mjs';
import {BRAND, CTA_TYPES, MOODS, REFERENCES, VIDEO_TYPES, checkTts, spokenWords, ttsText} from './brand.mjs';
import {PipelineError, log, rel, writeJson} from './core.mjs';

const visualLanguage = () => fs.readFileSync(rel('docs', 'gorsel-dil.md'), 'utf8');

export const GORSEL = ['logo', 'kelime', 'sayi', 'sohbet', 'belge', 'karakter', 'uyari', 'karsilastirma', 'kaynak', 'liste', 'cta'];
const GORSEL_DESC = `Plan görsel türleri (her biri tam ekran, tek fikir):
- logo: 1-3 yapay zeka logosu çarpar (logolar zorunlu: chatgpt/claude/gemini); metin = altında kısa el yazısı (isteğe bağlı).
- kelime: dev el yazısı kinetik metin (metin zorunlu, en çok 24 karakter). Seste o an söylenen fikrin özü.
- sayi: dev sayı/tarih/yüzde (metin zorunlu, en çok 10 karakter, ör. "%90", "2026", "3 sn"); alt = altında açıklama.
- sohbet: sade sohbet penceresi; kullanıcı mesajı yazılır, yapay zeka cevaplar (sohbet zorunlu; logolar[0] = cevap verenin logosu).
- belge: kağıt belge, başlığı metin, satırların üstünden fosforlu kalem geçer; alt = belgeye vurulan kırmızı damga (ör. "İŞARETLİ").
- karakter: karakterimiz büyük, konuşma balonunda metin (en çok 28 karakter); poz zorunlu.
- uyari: kırmızı dev damga + sarsıntı (metin en çok 16 karakter, ör. "YAPMA", "DİKKAT"); alt = altında kısa satır.
- karsilastirma: yanlış (üstü çizilir) / doğru kağıtları.
- kaynak: kısa alıntı + kurum/yayın adı (doğrulanmış kaynaktan).
- liste: metin = küçük başlık; maddeler 2-3, her madde kendi kelimesinde belirir.
- cta: kapanış çağrısı (son plan, metin = büyük çağrı başlığı).`;

const Item = z.object({
  metin: z.string().describe('Madde metni, en çok 30 karakter'),
  kelime: z.string().describe('Maddenin ekrana gireceği an: bu sahnenin seslendirmesinde geçen TEK kelime, aynen'),
});
const Shot = z.object({
  kelime: z.string().describe('Planın başladığı an: bu sahnenin seslendirmesinde geçen TEK kelime, aynen yazıldığı gibi. Sahnenin ilk planı = sahnenin ilk kelimesi.'),
  gorsel: z.enum(GORSEL),
  metin: z.string().nullable().describe('Planın ana metni (türe göre sınır var)'),
  alt: z.string().nullable().describe('Küçük ek satır/damga, en çok 34 karakter'),
  logolar: z.array(z.enum(['chatgpt', 'claude', 'gemini'])).describe('Bu planda görünen logolar'),
  maddeler: z.array(Item).describe('yalnız liste planında 2-3 madde, diğerlerinde boş'),
  sohbet: z.object({kullanici: z.string(), yz: z.string()}).nullable().describe('yalnız sohbet planında; her biri en çok 70 karakter'),
  karsilastirma: z.object({yanlis: z.string(), dogru: z.string()}).nullable().describe('yalnız karsilastirma planında; her biri en çok 60 karakter'),
  alinti: z.object({metin: z.string(), kaynakAdi: z.string()}).nullable().describe('yalnız kaynak planında; metin en çok 90 karakter'),
  poz: z.enum(['talk', 'point', 'think', 'shrug', 'cheer', 'worried', 'shock', 'proud', 'idle']).nullable(),
  vurgu: z.enum(['amber', 'cyan', 'red', 'green']).describe('Renk anlamı: amber = insan/sen, cyan = yapay zeka/bilgi, red = hata/tehlike, green = çözüm'),
});
const Scene = z.object({
  tts: z.string().describe('Bu bölümün seslendirmesi: duygu etiketiyle başlar, cümle içinde etiket değişebilir, anahtar kelimeler BÜYÜK HARF'),
  planlar: z.array(Shot).describe('Bu bölümün planları, seslendirmedeki sırayla'),
});
export const Script = z.object({
  baslik: z.string(),
  kancaTuru: z.enum(['soru', 'uyari-yapma', 'kimlik', 'sasirtici-gercek', 'karsilastirma']),
  ctaTuru: z.enum(['takip', 'kaydet-paylas', 'soru']),
  sahneler: z.array(Scene).describe('4-6 bölüm; ilki kanca, sonuncusu kapanış (son planı cta)'),
  senaryoMd: z.string().describe('İnsan okuyacak senaryo: plan plan görsel + seslendirme, sonunda kaynak listesi (markdown)'),
  instagramAciklama: z.string().describe('Reels açıklaması: 2-4 kısa satır + kaynak notu; hashtag içermez'),
  hashtagler: z.array(z.string()).describe('5-8 hashtag, # ile'),
  kapak: z.object({
    baslik: z.string().describe("Kapak başlığı: tek bakışta konu, en çok 2 satır (satırlar \\n ile ayrılır), her satır en çok 18 karakter, TAM OLARAK bir vurgu *yıldızlı* (1-2 kelime). Ör: 'Geçmiş kapalı ama\\n*silinmedi*'"),
    vurgu: z.enum(['amber', 'cyan', 'red', 'green']).describe('Vurgu kelimesinin rengi (renk anlamına göre)'),
    gorsel: z.object({
      tur: z.enum(['sayi', 'sohbet', 'karsilastirma', 'damga']).describe('TEK simge: sayi = dev sayı/süre; sohbet = tek soru-cevap; karsilastirma = yanlış/doğru; damga = kağıttaki iddia + üstüne damga'),
      ana: z.string().describe('sayi: dev sayı (en çok 6 karakter, ör. 2 AY, %22); damga: kağıttaki iddia (en çok 24 karakter); diğerlerinde boş'),
      alt: z.string().nullable().describe('sayi: altındaki kısa açıklama (en çok 30 karakter); damga: küçük etiket (ör. viral iddia)'),
      damga: z.string().nullable().describe('sohbet/damga türünde kırmızı damga metni, en çok 14 karakter (ör. KANIT YOK)'),
      sohbet: z.object({kullanici: z.string(), yz: z.string()}).nullable().describe('yalnız sohbet: her biri en çok 24 karakter'),
      karsilastirma: z.object({yanlis: z.string(), dogru: z.string()}).nullable().describe('yalnız karsilastirma: her biri en çok 34 karakter'),
    }),
  }).describe('Kapak: kısa başlık + ortada konuyu tek bakışta anlatan TEK simge. Karakter yok, logo yok, kalabalık yok.'),
  kaynaklar: z.array(z.object({url: z.string(), baslik: z.string()})),
});

// Ölçülen konuşma hızı ≈ 2 kelime/sn; video = ses + ~1 sn. Az kelime, sakin tempo: metinli planlar okunacak kadar ekranda kalır.
const WORDS = {min: 62, max: 74};
const SHOTS = {min: 10, max: 16};
const MAX_GAP = 9; // iki plan arası en çok 9 sesli kelime (≈4.5 sn)
const MIN_GAP = 4; // her plan en az 4 kelime (≈2 sn) ekranda
const READ_GAP = 6; // okunacak metinli planlar (liste/sohbet/karşılaştırma/kaynak/belge) en az 6 kelime (≈3 sn)
const READ_TYPES = ['liste', 'sohbet', 'karsilastirma', 'kaynak', 'belge'];
const HOOK_WORDS = 10; // ilk ≈5 sn
const HOOK_SHOTS = 3;
const MAX = {kelime: 24, sayi: 10, uyari: 16, karakter: 28, belge: 34, liste: 30, cta: 26, logo: 26, alt: 34, sohbet: 70, yanlis: 60, alinti: 90, kapak: 22};

export const norm = (w) => w.toLocaleLowerCase('tr-TR').replace(/[^\p{L}\p{N}]/gu, '');

// Her planın sahne içindeki kelime sırası. Sahnenin ilk planı her zaman 0. kelimeden başlar.
export const anchorIndexes = (scene) => {
  const words = spokenWords(scene.tts).map(norm);
  let prev = -1;
  return scene.planlar.map((p, k) => {
    if (k === 0) return (prev = 0);
    const at = words.indexOf(norm(p.kelime), prev + 1);
    if (at < 0) return -1;
    return (prev = at);
  });
};

export const checkScript = (s, sourceUrls, allowedTools = [], fixedHook = null, fixedOutro = null) => {
  const e = [...checkTts(s.sahneler, allowedTools)];
  const n = s.sahneler.length;
  if (n < 4 || n > 6) e.push(`Bölüm sayısı ${n}; 4-6 olmalı.`);
  const shots = s.sahneler.flatMap((x) => x.planlar);
  if (shots.length < SHOTS.min || shots.length > SHOTS.max) e.push(`Toplam ${shots.length} plan; ${SHOTS.min}-${SHOTS.max} olmalı (her plan 1.5-3 sn).`);
  const total = s.sahneler.reduce((a, x) => a + spokenWords(x.tts).length, 0);
  if (total < WORDS.min || total > WORDS.max) e.push(`Toplam ${total} sesli kelime; ${WORDS.min}-${WORDS.max} olmalı (35-40 sn).`);
  {
    const k = s.kapak, lines = k.baslik.split('\n');
    if (lines.length > 2) e.push(`kapak.baslik ${lines.length} satır > 2.`);
    for (const l of lines) if (l.replace(/\*/g, '').length > 18) e.push(`kapak.baslik satırı "${l}" > 18 karakter.`);
    if ((k.baslik.match(/\*[^*]+\*/g) ?? []).length !== 1) e.push('kapak.baslik tam olarak bir *vurgu* içermeli.');
    const g = k.gorsel;
    if (g.tur === 'sayi' && (!g.ana || g.ana.length > 6)) e.push(`kapak sayi "${g.ana}" 1-6 karakter olmalı.`);
    if (g.tur === 'damga' && (!g.ana || g.ana.length > 24)) e.push(`kapak damga metni "${g.ana}" 1-24 karakter olmalı.`);
    if (g.damga && g.damga.length > 14) e.push(`kapak damgası "${g.damga}" > 14 karakter.`);
    if (g.tur === 'sohbet' && !g.sohbet) e.push('kapak sohbet türünde sohbet alanı boş.');
    if (g.tur === 'karsilastirma' && !g.karsilastirma) e.push('kapak karsilastirma türünde karsilastirma alanı boş.');
  }

  // Kanca: ilk cümle kısa, ilk ≈5 sn'de en az 4 plan, ilk 4 planda logo.
  const first = spokenWords(s.sahneler[0]?.tts ?? '');
  const firstSentence = first.findIndex((w) => /[.?!…]$/.test(w)) + 1 || first.length;
  if (fixedHook) {
    // Seri videosu: ilk cümle sabit kanca, aynen (noktalama/büyük-küçük harf hariç).
    const norm = (t) => spokenWords(t).map((w) => w.toLocaleLowerCase('tr-TR').replace(/[^\p{L}\p{N}']/gu, ''));
    const want = norm(fixedHook), got = norm(s.sahneler[0]?.tts ?? '').slice(0, want.length);
    if (want.join(' ') !== got.join(' ')) e.push(`Seri videosu: ilk bölüm AYNEN "${fixedHook}" ile başlamalı (şu an: "${got.join(' ')}").`);
  }
  if (fixedOutro) {
    const norm = (t) => spokenWords(t).map((w) => w.toLocaleLowerCase('tr-TR').replace(/[^\p{L}\p{N}']/gu, ''));
    const want = norm(fixedOutro), got = norm(s.sahneler.at(-1)?.tts ?? '').slice(-want.length);
    if (want.join(' ') !== got.join(' ')) e.push(`Son bölüm AYNEN "${fixedOutro}" ile bitmeli (şu an: "${got.join(' ')}").`);
  }
  if (!fixedHook && firstSentence > 12) e.push(`Kanca cümlesi ${firstSentence} kelime; en çok 12 (ilk 3 sn'de vurmalı).`);

  // Kelime çapaları → genel sıra; boşluk ve kanca yoğunluğu.
  let offset = 0;
  const global = [];
  s.sahneler.forEach((x, i) => {
    const idx = anchorIndexes(x);
    const len = spokenWords(x.tts).length;
    if (!x.planlar.length) e.push(`Bölüm ${i + 1}: plan yok.`);
    idx.forEach((a, k) => {
      if (a < 0) e.push(`Bölüm ${i + 1}, plan ${k + 1}: kelime "${x.planlar[k].kelime}" seslendirmede önceki plandan SONRA geçmiyor (kelime aynen ve sırayla olmalı).`);
      else global.push(offset + a);
    });
    offset += len;
  });
  if (global.length === shots.length) {
    for (let k = 1; k <= global.length; k++) {
      const gap = (global[k] ?? total) - global[k - 1];
      if (gap > MAX_GAP) e.push(`Plan ${k} ${gap} kelime sürüyor (≈${(gap / 2).toFixed(1)} sn); en çok ${MAX_GAP}. Araya plan ekle.`);
      const need = READ_TYPES.includes(shots[k - 1].gorsel) ? READ_GAP : MIN_GAP;
      if (gap < need) e.push(`Plan ${k} (${shots[k - 1].gorsel}) yalnız ${gap} kelime ekranda; en az ${need} (izleyici okuyup anlamadan geçmesin). Planı birleştir ya da sonrakini ileri al.`);
    }
    const early = global.filter((g) => g < HOOK_WORDS).length;
    if (early < HOOK_SHOTS) e.push(`İlk ${HOOK_WORDS} kelimede (≈5 sn) ${early} plan var; en az ${HOOK_SHOTS} olmalı (kanca görsel olarak yoğun).`);
  }
  if (!shots.slice(0, 4).some((p) => p.logolar.length)) e.push('İlk 4 planın en az birinde yapay zeka logosu olmalı.');
  if (shots.filter((p) => p.logolar.length).length < 2) e.push('En az 2 planda logo olmalı (konu yapay zeka).');
  if (new Set(shots.map((p) => p.gorsel)).size < 6) e.push('En az 6 farklı görsel türü kullan (çeşitlilik).');
  shots.forEach((p, k) => {
    if (k && shots[k - 1].gorsel === p.gorsel) e.push(`Plan ${k} ve ${k + 1} aynı tür (${p.gorsel}); art arda aynı tür olmaz.`);
  });
  if (shots.at(-1)?.gorsel !== 'cta') e.push('Son plan cta olmalı.');
  if (shots.slice(0, -1).some((p) => p.gorsel === 'cta')) e.push('cta yalnız son plan olabilir.');

  shots.forEach((p, k) => {
    const L = `Plan ${k + 1} (${p.gorsel})`;
    const len = (p.metin ?? '').length;
    if (['kelime', 'sayi', 'uyari', 'karakter', 'belge', 'cta'].includes(p.gorsel) && !p.metin) e.push(`${L}: metin boş.`);
    if (MAX[p.gorsel] && len > MAX[p.gorsel]) e.push(`${L}: metin ${len} karakter > ${MAX[p.gorsel]}.`);
    if (p.alt && p.alt.length > MAX.alt) e.push(`${L}: alt ${p.alt.length} karakter > ${MAX.alt}.`);
    if (p.gorsel === 'logo' && !p.logolar.length) e.push(`${L}: logolar boş.`);
    if (p.gorsel === 'karakter' && !p.poz) e.push(`${L}: poz boş.`);
    if (p.gorsel === 'sohbet' && !p.sohbet) e.push(`${L}: sohbet alanı boş.`);
    if (p.sohbet && (p.sohbet.kullanici.length > MAX.sohbet || p.sohbet.yz.length > MAX.sohbet)) e.push(`${L}: sohbet metni uzun.`);
    if (p.gorsel === 'karsilastirma' && !p.karsilastirma) e.push(`${L}: karsilastirma alanı boş.`);
    if (p.karsilastirma && (p.karsilastirma.yanlis.length > MAX.yanlis || p.karsilastirma.dogru.length > MAX.yanlis)) e.push(`${L}: karşılaştırma metni uzun.`);
    if (p.gorsel === 'kaynak' && !p.alinti) e.push(`${L}: alinti alanı boş.`);
    if (p.alinti && p.alinti.metin.length > MAX.alinti) e.push(`${L}: alıntı uzun.`);
    if (p.gorsel === 'liste' && (p.maddeler.length < 2 || p.maddeler.length > 3)) e.push(`${L}: 2-3 madde olmalı.`);
    for (const m of p.maddeler) if (m.metin.length > MAX.liste) e.push(`${L}: madde "${m.metin}" uzun.`);
  });
  // Liste maddelerinin kelimeleri o bölümde geçmeli.
  s.sahneler.forEach((x, i) => {
    const words = spokenWords(x.tts).map(norm);
    for (const p of x.planlar) for (const m of p.maddeler) if (!words.includes(norm(m.kelime))) e.push(`Bölüm ${i + 1}: madde kelimesi "${m.kelime}" seslendirmede yok.`);
  });
  if (!shots.some((p) => p.gorsel === 'kaynak')) e.push('En az bir kaynak planı olmalı (güvenilirlik).');
  const bad = s.kaynaklar.filter((k) => !sourceUrls.has(k.url));
  if (!s.kaynaklar.length) e.push('Kaynak listesi boş.');
  if (bad.length) e.push(`Konu kartında olmayan kaynak URL'leri: ${bad.map((b) => b.url).join(', ')}`);
  return e;
};

const PROMPT_RULES = (ctaChoices, prevCta, tools = []) => `İSTEK: 35-40 saniyelik dikey Reels: seslendirme + kelimeye bağlı kurgu (plan listesi).

SOMUTLUK (eğitim hesabı): izleyici video bitince NE yapacağını tam bilmeli: hangi menü/buton, ne yazacak (kısa örnek komut), hangi işte. Soyut yorum, gündem anlatısı, "yapay zeka nereye gidiyor" YOK. Önce/sonra ya da sıradan/usta karşılaştırması ekranda görünsün.

KANCA (ilk 3 saniye, en önemli kısım):
- AMAÇ: izleyici ilk 3 saniyede "aaa, bu BENDEN bahsediyor" ya da "bu tam benim işime yarar, bir dinleyeyim" demeli. Kaydırmayı durduran şey kendini tanımak: izleyicinin HER GÜN yaptığı somut bir alışkanlığı/sıkıntıyı (ödevi kopyalamak, aynı şeyi tekrar yazmak, cevaba güvenememek...) onun ağzından, "sen" diye adresle.
- İlk cümle en çok 12 kelime, "sen"e doğrudan vurur ve izleyicide "bunu kaçırırsam kaybederim" hissi uyandırır: tanıdık sahne/alışkanlık, merak boşluğu, kayıp/risk, şaşırtıcı gerçek ya da "yanlış yapıyorsun" çerçevesi. Genel/soyut kanca ("yapay zeka çok gelişti") YASAK.
- Selamlama, giriş, "bugün size..." YOK. İlk kelimeden konuya gir.
- Çerçeve sert olabilir ama iddia kaynaklarla doğrulanabilir kalmalı: abartma, uydurma, yalan vaat YOK (marka güvenilirliği).
- Kancada açık döngü kur (ör. "asıl önemlisi sonda", "üçüncüsü herkesi şaşırtıyor"); cevabı ancak sona doğru ver.

AKIŞ (izleyiciyi sonuna kadar tut):
- BAŞLANGIÇ SEVİYESİ: hiç kullanmamış biri bile anlamalı. Teknik/İngilizce terimi (prompt, Gem, panel, skill, pivot...) ilk geçtiği yerde tek cümleyle açıkla ("prompt, yani yapay zekaya yazdığın mesaj"). Menü/buton adını söylerken nerede olduğunu da söyle.
- Tam, açık cümleler (5-12 kelime); kısaltma, ima ve atlama yok. Bir cümlede tek bilgi. Adımları "önce / sonra / en son" diye sırala.
- Her cümle bir sonrakine merak bıraksın; dolgu cümlesi yok.
- Ritim: kanca → neden önemli → somut gösterim → beklenmedik detay (kaynakla) → net ne yapmalı → kapanış çağrısı.
- Sürükleyici VE açıklayıcı: kancadaki vaadi adım adım öde, izleyici her cümlede "sonra ne olacak" desin; anlatım hiçbir yerde anlaşılmazlık uğruna hızlanmasın.
- Seslendirme toplam ${WORDS.min}-${WORDS.max} sesli kelime (etiketler hariç). Sakin, net, samimi ve duygulu bir anlatım; acele yok.

SES ETİKETLERİ (ElevenLabs v4):
- Her bölüm bir etiketle başlar; cümle içinde de etiket değiştir. İzinli: ${MOODS.map((m) => `[${m}]`).join(' ')}. En az 4 farklı etiket.
- Kanca [curious] ya da [excited]/[surprised]; gizem/kritik bilgi [softly] ya da [whispers]; uyarı [serious]; çözüm [confident]; kapanış [excited] ya da [calm].
- [short pause] en çok 3 kez (yalnız gerçekten vurgu gereken yerde). Anahtar kelimeler BÜYÜK HARF.

KURGU (planlar):
- ${SHOTS.min}-${SHOTS.max} plan. Her plan seslendirmedeki bir kelimede başlar (kelime alanı, aynen ve sırayla); görsel o an söylenenle birebir eşleşir.
- İki plan arasında en çok ${MAX_GAP} sesli kelime. İlk ${HOOK_WORDS} kelimede en az ${HOOK_SHOTS} plan. Her plan en az ${MIN_GAP} kelime ekranda kalır; liste/sohbet/karşılaştırma/kaynak/belge planları en az ${READ_GAP} kelime (okunacak kadar). Ekran metni kısa ve sade Türkçe; izleyici okuyup anlamadan bir sonraki plana geçilmez.
- Konu yapay zeka: logolar ekranda görünür (ilk 4 planda en az bir logo planı, toplamda en az 2 logolu plan). Seste yalnız konu aracı adıyla söylenebilir: ${tools.length ? tools.join(', ') : '(konu aracı yok → seste araç adı YOK)'}; diğerleri "yapay zeka". Ekranda logo VAR.
- En az 6 farklı görsel türü; art arda aynı tür yok; en az bir kaynak planı; son plan cta.
- Ekran metni kısa ve seste söylenenin özü (altyazının kopyası değil).
${GORSEL_DESC}

KAPANIŞ: son bölüm izleyiciye açıkça HEM kaydetmesini HEM takip etmesini söyler, kısa ve gerekçeli (ör. "Lazım olunca bulmak için kaydet, bunun gibi kullanımlar için takip et."). Son plan cta (ekran metni kısa, ör. "KAYDET + TAKİP ET"). ctaTuru alanına şunlardan biri: ${ctaChoices.join(', ')} (önceki videonunki "${prevCta ?? 'yok'}" idi); bu alan yalnız vurgunun yönü, kaydet+takip çağrısı her videoda var.`;

export const writeScript = async (cfg, topic, prevCta, dir) => {
  const sourceUrls = new Set(topic.kaynaklar.map((k) => k.url));
  const ctaChoices = CTA_TYPES.filter((c) => c !== prevCta);
  const system = `${BRAND}\n\n${REFERENCES}\n\nGÖRSEL DİL (planlarda uy):\n${visualLanguage()}`;
  const base = `Konu: ${topic.baslik}\nTür: ${topic.tur} — ${VIDEO_TYPES[topic.tur]}\nÖzet: ${topic.ozet}\nKanca fikri: ${topic.kanca}${topic.farkimiz ? `
İlham: ${topic.ilham?.aciklama ?? ''}
Farkımız (buna göre yaz; ilham kaynağının metnini/anlatımını KOPYALAMA): ${topic.farkimiz}` : ''}
Doğrulanmış kaynaklar (yalnız bunları kullan, iddiaları bunlarla sınırla):\n${topic.kaynaklar.map((k) => `- ${k.url} — ${k.neyiDogruluyor}`).join('\n')}

${topic.adimlar?.length ? `İzleyicinin uygulayacağı adımlar (videoda net gösterilmeli):\n${topic.adimlar.map((a, i) => `${i + 1}. ${a}`).join('\n')}\n` : ''}
${PROMPT_RULES(ctaChoices, prevCta, topic.araclar ?? [])}${topic.sabitKanca ? `

SERİ VİDEOSU (${topic.seri ?? ''}): kanca SABİT. İlk bölümün tts'i ses etiketinden sonra AYNEN şu cümleyle başlar: "${topic.sabitKanca}" — kelimesi kelimesine, değiştirme. Hemen ardından bu bölümün konusunu tek cümlede söyle. Yukarıdaki 'ilk cümle en çok 12 kelime' kuralı yerine bu geçerli; kanca planı yoğunluğu ve logo kuralları aynen geçerli.` : ''}${topic.sabitKapanis ? `

KAPANIŞ SABİT: son bölümün tts'i AYNEN şu cümlelerle biter (CTA bunun içinde, ayrıca CTA cümlesi ekleme): "${topic.sabitKapanis}"` : ''}`;

  let feedback = '';
  for (let attempt = 1; attempt <= 3; attempt++) {
    const s = await structured(cfg, 'senaryo', system, base + feedback, Script);
    const errors = checkScript(s, sourceUrls, topic.araclar ?? [], topic.sabitKanca ?? null, topic.sabitKapanis ?? null);
    if (!errors.length) {
      fs.mkdirSync(dir, {recursive: true});
      const tts = ttsText(s.sahneler);
      fs.writeFileSync(path.join(dir, 'senaryo.md'), s.senaryoMd + '\n');
      fs.writeFileSync(path.join(dir, 'elevenlabs-metni.txt'), tts + '\n');
      const plan = {...s, konu: topic.baslik, tur: topic.tur, toplamKelime: s.sahneler.reduce((a, x) => a + spokenWords(x.tts).length, 0)};
      writeJson(path.join(dir, 'plan.json'), plan);
      log.info('senaryo', `"${s.baslik}" yazıldı (${s.sahneler.length} bölüm, ${s.sahneler.flatMap((x) => x.planlar).length} plan, ${plan.toplamKelime} kelime, CTA: ${s.ctaTuru}).`);
      return plan;
    }
    log.warn('senaryo', `Deneme ${attempt} kurallara uymadı:\n  - ${errors.join('\n  - ')}`);
    feedback = `\n\nÖNCEKİ DENEMEN ŞU KURALLARI ÇİĞNEDİ, düzelterek baştan yaz:\n- ${errors.join('\n- ')}`;
  }
  throw new PipelineError('senaryo', 'Senaryo üç denemede de marka/kurgu kurallarına uymadı (ayrıntı logda).');
};
