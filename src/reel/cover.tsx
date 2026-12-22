import React from 'react';
import {AbsoluteFill} from 'remotion';
import {C} from '../theme';
import {GrainOverlay, HandPath, TornPaper, stamp} from './kagit';
import {HAND, INTER, MONO, fit, useReelFonts} from './hand';
import type {Accent, CoverProps, CoverVisual} from './types';

// Kapak: TEK bakışta konu. Üstte kısa başlık (tek vurgu kelimesi renkli), ortada TEK simge, başka bir şey yok.
// Profil ızgarası 3:4 kırpar (y ≈ 240–1680): her şey 300–1600 arasında.
const ACC: Record<Accent, string> = {amber: C.amber, cyan: C.cyan, red: C.red, green: C.green};
const ON_PAPER: Record<Accent, string> = {amber: '#c27d00', cyan: '#0b7fa6', red: '#d42b3e', green: '#16884a'};
const PAPER = '#f4f1ea';
const DONE = {f: 100, at: 0}; // still: tüm animasyonlar bitmiş

// "Geçmiş kapalı ama\n*silinmedi*" → satırlar, *…* vurgu.
const Headline: React.FC<{text: string; accent: Accent}> = ({text, accent}) => {
  const lines = text.split('\n');
  const plain = lines.map((l) => l.replace(/\*/g, ''));
  const size = Math.min(170, ...plain.map((l) => fit(l, 960, 170, 0.43)));
  return (
    <div style={{position: 'absolute', left: 60, top: 300, width: 960, textAlign: 'center', transform: 'rotate(-2deg)'}}>
      {lines.map((l, i) => (
        <div key={i} style={{...HAND(size), lineHeight: 1.08, textShadow: '7px 7px 0 #000'}}>
          {l.split(/(\*[^*]+\*)/).filter(Boolean).map((p, k) =>
            p.startsWith('*') ? (
              <span key={k} style={{position: 'relative', display: 'inline-block', color: ACC[accent]}}>
                {p.slice(1, -1)}
                <svg viewBox="0 0 100 20" preserveAspectRatio="none" style={{position: 'absolute', left: '-3%', bottom: '-6%', width: '106%', height: size * 0.18, overflow: 'visible'}}>
                  <path d="M0,12 Q30,18 55,10 T100,11" fill="none" stroke={ACC[accent]} strokeWidth={8} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                </svg>
              </span>
            ) : <span key={k}>{p}</span>,
          )}
        </div>
      ))}
    </div>
  );
};

const Stamp: React.FC<{text: string; color: string; y: number; rot?: number; size?: number}> = ({text, color, y, rot = -8, size = 92}) => (
  <div style={{position: 'absolute', left: 0, top: y, width: 1080, display: 'flex', justifyContent: 'center', transform: stamp(DONE.f, DONE.at, rot).transform}}>
    <div style={{...HAND(size, color), padding: '0 34px', border: `8px solid ${color}`, borderRadius: '16px 26px 14px 30px', background: 'rgba(10,10,12,0.82)', whiteSpace: 'nowrap'}}>{text}</div>
  </div>
);

const Visual: React.FC<{v: CoverVisual; accent: Accent}> = ({v, accent}) => {
  const col = ACC[accent];
  switch (v.tur) {
    case 'sayi': {
      const size = fit(v.ana, 820, 330, 0.62);
      return (
        <>
          <div style={{position: 'absolute', left: 0, top: 820, width: 1080, textAlign: 'center'}}>
            <div style={{fontFamily: 'Inter', fontWeight: 900, fontSize: size, lineHeight: 1, color: col, letterSpacing: -6, textShadow: '10px 10px 0 #000'}}>{v.ana}</div>
          </div>
          <svg width={1080} height={1920} style={{position: 'absolute', inset: 0}}>
            <HandPath f={DONE.f} at={DONE.at} color={C.text} width={7} len={2600}
              d="M560,800 C860,780 960,900 930,1010 C900,1150 300,1190 170,1050 C90,950 220,800 600,812" />
          </svg>
          {v.alt && <div style={{position: 'absolute', left: 90, top: 1270, width: 900, textAlign: 'center', ...HAND(fit(v.alt, 900, 84, 0.42), C.text, 700)}}>{v.alt}</div>}
        </>
      );
    }
    case 'sohbet': {
      const s = v.sohbet ?? {kullanici: v.ana, yz: v.alt ?? ''};
      return (
        <div style={{position: 'absolute', left: 110, top: 800, width: 860, height: 520, background: C.panel, border: `4px solid ${C.line}`, borderRadius: 30, boxShadow: '14px 16px 0 rgba(0,0,0,0.55)'}}>
          <div style={{position: 'absolute', right: 40, top: 60, maxWidth: 620, padding: '22px 34px', background: '#2a2a31', borderRadius: '30px 30px 8px 30px', ...INTER(fit(s.kullanici, 560, 62, 0.58), C.text)}}>{s.kullanici}</div>
          <div style={{position: 'absolute', left: 40, top: 250, maxWidth: 640, padding: '22px 34px', border: `4px solid ${C.cyan}`, borderRadius: '30px 30px 30px 8px', ...INTER(fit(s.yz, 580, 72, 0.58), C.cyan)}}>{s.yz}</div>
          {v.damga && <Stamp text={v.damga} color={ACC[v.damgaRenk ?? 'red']} y={400} rot={-7} size={84} />}
        </div>
      );
    }
    case 'karsilastirma': {
      const k = v.karsilastirma ?? {yanlis: v.ana, dogru: v.alt ?? ''};
      const row = (ok: boolean, text: string, y: number, rot: number, seed: number) => (
        <div style={{position: 'absolute', left: 110, top: y, transform: `rotate(${rot}deg)`}}>
          <TornPaper w={860} h={210} seed={seed} color={PAPER} shadow={0.5}>
            <div style={{display: 'flex', alignItems: 'center', gap: 26, height: '100%', padding: '0 46px'}}>
              <div style={{...HAND(110, ok ? ON_PAPER.green : ON_PAPER.red)}}>{ok ? '✓' : '✗'}</div>
              <div style={{...INTER(fit(text, 640, 58, 0.58), '#0a0a0c'), textDecoration: ok ? 'none' : `line-through 6px ${ON_PAPER.red}`}}>{text}</div>
            </div>
          </TornPaper>
        </div>
      );
      return <>{row(false, k.yanlis, 830, -2, 3)}{row(true, k.dogru, 1110, 1.5, 7)}</>;
    }
    case 'damga': {
      const size = fit(v.ana, 720, 150, 0.5);
      return (
        <>
          <div style={{position: 'absolute', left: 150, top: 820, transform: 'rotate(-3deg)'}}>
            <TornPaper w={780} h={400} seed={5} color={PAPER} shadow={0.55}>
              <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', gap: 10}}>
                {v.alt && <div style={MONO(30, '#55524c')}>{v.alt.toLocaleUpperCase('tr-TR')}</div>}
                <div style={{...HAND(size, '#0a0a0c'), textAlign: 'center'}}>{v.ana}</div>
              </div>
            </TornPaper>
          </div>
          {v.damga && <Stamp text={v.damga} color={ACC[v.damgaRenk ?? 'red']} y={1175} rot={-9} size={96} />}
        </>
      );
    }
  }
};

export const AutoReelCover: React.FC<CoverProps> = ({title, baslik, vurgu = 'amber', gorsel, handle = '@hesabin'}) => {
  useReelFonts();
  // Eski props (yalnız title) için: başlık + amber alt çizgi.
  const head = baslik ?? (title ? `*${title}*` : '');
  return (
    <AbsoluteFill style={{background: C.bg}}>
      <Headline text={head} accent={baslik ? vurgu : 'amber'} />
      {gorsel && <Visual v={gorsel} accent={vurgu} />}
      <div style={{position: 'absolute', top: 1520, width: 1080, textAlign: 'center', ...MONO(32, C.dim)}}>{handle}</div>
      <GrainOverlay opacity={0.1} />
    </AbsoluteFill>
  );
};

export const COVER_DEMO: CoverProps = {
  baslik: 'Yapay zekaya\n*bağırma*', vurgu: 'red',
  gorsel: {tur: 'damga', ana: 'ÇOK ÖNEMLİ!!!', alt: 'komutun', damga: 'GEREKSİZ'},
};
