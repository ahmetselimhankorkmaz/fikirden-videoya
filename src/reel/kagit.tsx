import React from 'react';
import {AbsoluteFill, interpolate} from 'remotion';

// Görsel dil: el yapımı / editoryal parçalar. Glow yok, cam/blur kart yok, gölgeler NET düşer.

const cl = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

// Basit deterministik rastgele (her render aynı kare).
export const rnd = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

// Tüm kadrajın üstünde film-grain / kağıt dokusu.
export const GrainOverlay: React.FC<{opacity?: number; seed?: number}> = ({opacity = 0.08, seed = 1}) => (
  <AbsoluteFill style={{pointerEvents: 'none', mixBlendMode: 'overlay', opacity}}>
    <svg width="100%" height="100%">
      <filter id={`grain-${seed}`}>
        <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed={seed} stitchTiles="stitch" />
        <feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.9 0" />
      </filter>
      <rect width="100%" height="100%" filter={`url(#grain-${seed})`} />
    </svg>
  </AbsoluteFill>
);

// "stamp/snap" girişi: büyük başlar, hafif döner, 6 karede yerine oturur.
export const stamp = (f: number, at: number, baseRot = 0) => {
  const t = f - at;
  const s = interpolate(t, [0, 6], [1.18, 1], cl);
  const r = interpolate(t, [0, 6], [baseRot - 4, baseRot], cl);
  return {transform: `scale(${s}) rotate(${r}deg)`, visible: t >= 0};
};

// Elle çizilmiş yol: draw-on animasyonu (dash). d = SVG path, len = yaklaşık yol uzunluğu.
export const HandPath: React.FC<{
  d: string; f: number; at: number; dur?: number; color: string; width?: number; len?: number;
}> = ({d, f, at, dur = 9, color, width = 6, len = 1400}) => {
  const p = interpolate(f - at, [0, dur], [0, 1], cl);
  if (p <= 0) return null;
  return (
    <path d={d} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round"
      strokeDasharray={len} strokeDashoffset={len * (1 - p)} />
  );
};

// Düzensiz (yırtık) kenar: her kenarda küçük titreşimli noktalar, yüzde cinsinden polygon.
export const tornClip = (seed: number, jag = 1.6) => {
  const pts: string[] = [];
  const N = 14;
  const j = (i: number) => rnd(seed * 97 + i) * jag;
  for (let i = 0; i <= N; i++) pts.push(`${(i / N) * 100}% ${j(i)}%`);
  for (let i = 1; i <= N; i++) pts.push(`${100 - j(i + 20)}% ${(i / N) * 100}%`);
  for (let i = 1; i <= N; i++) pts.push(`${100 - (i / N) * 100}% ${100 - j(i + 40)}%`);
  for (let i = 1; i < N; i++) pts.push(`${j(i + 60)}% ${100 - (i / N) * 100}%`);
  return `polygon(${pts.join(',')})`;
};

// Yapıştırılmış kağıt: cam-morfizm kart yerine. Gölge ayrı, aynı kesimle, net ofsetli.
export const TornPaper: React.FC<{
  w: number; h: number; seed: number; color: string; shadow?: number; children: React.ReactNode;
}> = ({w, h, seed, color, shadow = 0.4, children}) => {
  const clip = tornClip(seed);
  return (
    <div style={{position: 'relative', width: w, height: h}}>
      <div style={{position: 'absolute', inset: 0, transform: 'translate(9px, 12px)', background: `rgba(0,0,0,${shadow})`, clipPath: clip}} />
      <div style={{position: 'absolute', inset: 0, background: color, clipPath: clip, overflow: 'hidden'}}>{children}</div>
    </div>
  );
};
