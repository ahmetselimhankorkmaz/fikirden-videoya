import React, {useEffect, useState} from 'react';
import {Img, continueRender, delayRender, staticFile} from 'remotion';
import {C} from '../theme';
import {loadFonts} from '../fonts';
import type {Logo} from './types';

// Görsel dil: başlık/etiket/damga = gerçek el yazısı (Caveat; Türkçe glifler latin + latin-ext).
// Distressed/stencil font YOK. Yapısal metin Inter / JetBrains Mono kalır.
const FACES: [string, string, string][] = [
  ['Caveat', '400', 'caveat'],
  ['Caveat', '700', 'caveat'],
];
let loaded: Promise<unknown> | null = null;
export const useReelFonts = () => {
  const [handle] = useState(() => delayRender('reel-fonts'));
  useEffect(() => {
    loadFonts();
    loaded ??= Promise.all(
      FACES.flatMap(([family, weight, file]) =>
        ['latin', 'latin-ext'].map((sub) => {
          const face = new FontFace(family, `url(${staticFile(`fonts/${file}-${sub}-${weight}-normal.woff2`)})`, {weight});
          document.fonts.add(face);
          return face.load();
        }),
      ),
    );
    loaded.then(() => continueRender(handle)).catch(() => continueRender(handle));
  }, [handle]);
};

export const HAND = (size: number, color: string = C.text, weight = 700): React.CSSProperties => ({
  fontFamily: 'Caveat', fontWeight: weight, fontSize: size, lineHeight: 1.12, color,
});
export const INTER = (size: number, color: string = C.text, weight = 800): React.CSSProperties => ({
  fontFamily: 'Inter', fontWeight: weight, fontSize: size, lineHeight: 1.25, color,
});
export const MONO = (size: number, color: string = C.dim): React.CSSProperties => ({
  fontFamily: 'JetBrains Mono', fontWeight: 500, fontSize: size, color, letterSpacing: 2,
});

// Yaklaşık genişlik ile sığdırma (Caveat ~0.42em, Inter 800 ~0.58em ortalama karakter).
export const fit = (text: string, maxW: number, base: number, k: number, lines = 1) => {
  const longest = Math.max(...text.split('\n').map((l) => l.length), 1);
  const perLine = lines > 1 ? Math.ceil(text.length / lines) * 1.15 : longest;
  return Math.min(base, Math.floor(maxW / (perLine * k)));
};

export const LOGO_FILE: Record<Logo, string> = {chatgpt: 'logos/openai.svg', claude: 'logos/claude.svg', gemini: 'logos/gemini-color.svg'};
// Logo = kağıt kare üstünde, hafif dönük, net gölge. openai.svg krem dolgulu → koyu karede; diğerleri krem karede.
export const TILE_BG: Record<Logo, string> = {chatgpt: C.panel, claude: '#f4f1ea', gemini: '#f4f1ea'};
export const LogoTiles: React.FC<{logos: Logo[]; size?: number}> = ({logos, size = 110}) => (
  <div style={{display: 'flex', gap: 26, justifyContent: 'center'}}>
    {logos.map((l, i) => (
      <div key={l} style={{width: size, height: size, background: TILE_BG[l], border: `3px solid ${C.line}`, borderRadius: 18, display: 'flex', alignItems: 'center', justifyContent: 'center',
        transform: `rotate(${(i % 2 ? 1 : -1) * 3}deg)`, boxShadow: '6px 8px 0 rgba(0,0,0,0.45)'}}>
        <Img src={staticFile(LOGO_FILE[l])} style={{width: size * 0.62, height: size * 0.62, objectFit: 'contain'}} />
      </div>
    ))}
  </div>
);
