import React from 'react';
import {AbsoluteFill, Audio, CalculateMetadataFunction, staticFile, useCurrentFrame} from 'remotion';
import {C} from '../theme';
import {GrainOverlay} from './kagit';
import {BgDots, Captions, ShotView, shotCamera} from './scenes';
import {useReelFonts} from './hand';
import type {AutoReelProps, ReelShot} from './types';

// Otomasyonun ürettiği Reels (automation/). Plan listesi + kelime zamanları props olarak gelir; süre props.total.
// Planlar kelimede sert keser; her planın kendi girişi (slam/whip/punch/drop) ve kamera hareketi var.
export const AutoReel: React.FC<AutoReelProps> = ({audio, shots, words, cta, handle}) => {
  useReelFonts();
  const f = useCurrentFrame();
  const s = shots.find((x) => f >= x.start && f < x.end) ?? shots[shots.length - 1];
  return (
    <AbsoluteFill style={{background: C.bg, overflow: 'hidden'}}>
      {s && <BgDots f={f} i={s.i} />}
      {s && (
        <AbsoluteFill key={s.i} style={shotCamera(s, f, words)}>
          <ShotView s={s} f={f} cta={cta} handle={handle} />
        </AbsoluteFill>
      )}
      <Captions f={f} words={words} />
      <GrainOverlay opacity={0.1} />
      {audio && <Audio src={staticFile(audio)} />}
    </AbsoluteFill>
  );
};

export const calcAutoReel: CalculateMetadataFunction<AutoReelProps> = ({props}) => ({durationInFrames: Math.max(30, props.total)});

// Studio önizlemesi için örnek (ses yok): her plan türü bir kez. Gerçek props render.mjs'ten gelir.
const base: Omit<ReelShot, 'i' | 'start' | 'end' | 'gorsel'> = {metin: null, alt: null, logolar: [], maddeler: [], sohbet: null, karsilastirma: null, alinti: null, poz: null, vurgu: 'amber'};
const demo: Omit<ReelShot, 'i' | 'start' | 'end'>[] = [
  {...base, gorsel: 'logo', logolar: ['chatgpt', 'claude', 'gemini'], metin: 'metnine iz bırakıyor'},
  {...base, gorsel: 'kelime', metin: 'GÖRÜNMEZ iz', vurgu: 'red'},
  {...base, gorsel: 'uyari', metin: 'Dikkat', alt: 'Düzelttirdiğin metin bile', logolar: ['claude']},
  {...base, gorsel: 'sayi', metin: '%90', alt: 'kimse fark etmiyor', vurgu: 'cyan'},
  {...base, gorsel: 'sohbet', logolar: ['claude'], sohbet: {kullanici: 'Bu metni düzeltir misin?', yz: 'Tabii, işte düzeltilmiş hali.'}},
  {...base, gorsel: 'belge', metin: 'Proje raporu', alt: 'işaretli', logolar: ['claude']},
  {...base, gorsel: 'karakter', metin: 'Ben yazdım ama?', poz: 'shock'},
  {...base, gorsel: 'kelime', metin: 'dokundu ≠ yazdı', vurgu: 'cyan'},
  {...base, gorsel: 'karsilastirma', metin: 'Farkı gör', karsilastirma: {yanlis: 'Kullandığını sakla', dogru: 'Nasıl kullandığını söyle'}},
  {...base, gorsel: 'kaynak', alinti: {metin: 'Hafif düzenleme işareti silmez.', kaynakAdi: 'Global News'}},
  {...base, gorsel: 'liste', metin: 'Ne yapmalı?', maddeler: [{metin: 'Kullandığını söyle', at: 0}, {metin: 'Nasıl kullandığını yaz', at: 0}]},
  {...base, gorsel: 'cta', metin: 'Bunu kaydet', poz: 'cheer'},
];
const DEMO_LEN = 54;
const demoShots: ReelShot[] = demo.map((d, i) => ({
  ...d, i, start: i * DEMO_LEN, end: (i + 1) * DEMO_LEN,
  maddeler: d.maddeler.map((m, k) => ({...m, at: i * DEMO_LEN + 8 + k * 16})),
}) as ReelShot);
export const AUTO_REEL_DEMO: AutoReelProps = {
  audio: null,
  total: demo.length * DEMO_LEN,
  shots: demoShots,
  words: 'bu bir örnek altyazı ÖNİZLEME için ses yok'.split(' ').map((w, i) => ({w, s: 10 + i * 14, e: 22 + i * 14})),
  cta: 'kaydet-paylas',
  handle: '@hesabin',
};

export {AutoReelCover, COVER_DEMO} from './cover';
