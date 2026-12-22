// AutoReel props: otomasyon (automation/lib/render.mjs) üretir. Tüm zamanlar KARE cinsinden (30 fps).
// Kurgu plan (shot) tabanlıdır: her plan seslendirmedeki bir kelimede başlar.
export type Logo = 'chatgpt' | 'claude' | 'gemini';
export type PoseName = 'talk' | 'point' | 'think' | 'shrug' | 'cheer' | 'worried' | 'shock' | 'proud' | 'idle';
export type CtaType = 'takip' | 'kaydet-paylas' | 'soru';
export type Accent = 'amber' | 'cyan' | 'red' | 'green';
export type Gorsel = 'logo' | 'kelime' | 'sayi' | 'sohbet' | 'belge' | 'karakter' | 'uyari' | 'karsilastirma' | 'kaynak' | 'liste' | 'cta';

export type ReelShot = {
  i: number;
  gorsel: Gorsel;
  start: number;
  end: number;
  metin: string | null;
  alt: string | null;
  logolar: Logo[];
  maddeler: {metin: string; at: number}[];
  sohbet: {kullanici: string; yz: string} | null;
  karsilastirma: {yanlis: string; dogru: string} | null;
  alinti: {metin: string; kaynakAdi: string} | null;
  poz: PoseName | null;
  vurgu: Accent;
};

export type ReelWord = {w: string; s: number; e: number; b?: boolean}; // b = bölümün ilk kelimesi

export type AutoReelProps = {
  audio: string | null; // public/ altına göre yol
  total: number;
  shots: ReelShot[];
  words: ReelWord[];
  cta: CtaType;
  handle: string;
};

// Kapak: tek bakışta konu. baslik satır sonu ile en çok 2 satır, *kelime* = vurgu rengi. Tek simge (gorsel).
export type CoverVisual = {
  tur: 'sayi' | 'sohbet' | 'karsilastirma' | 'damga';
  ana: string; // sayi: dev sayı · damga: kağıttaki iddia/metin
  alt?: string | null; // sayi: altındaki kısa açıklama · damga: kağıdın küçük etiketi
  damga?: string | null; // damga metni (sohbet, damga)
  damgaRenk?: Accent | null; // varsayılan kırmızı
  sohbet?: {kullanici: string; yz: string} | null;
  karsilastirma?: {yanlis: string; dogru: string} | null;
};
export type CoverProps = {title?: string; baslik?: string; vurgu?: Accent; gorsel?: CoverVisual | null; handle?: string};
