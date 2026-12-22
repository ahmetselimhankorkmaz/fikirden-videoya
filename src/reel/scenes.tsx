import React from 'react';
import {Img, interpolate, staticFile} from 'remotion';
import {C} from '../theme';
import {Character, POSES, blinkAt} from '../Character';
import {HandPath, TornPaper, rnd, stamp} from './kagit';
import {HAND, INTER, LOGO_FILE, MONO, TILE_BG, fit} from './hand';
import type {Accent, CtaType, Logo, PoseName, ReelShot, ReelWord} from './types';

// Görsel dil: Reels hızında: plan başına tek fikir, 1.5-3 sn, kelimede kesme.
// Krem yırtık kağıt, el yazısı başlık/damga, elle çizgi, net gölge; glow / cam kart yok.
// Sohbet planı = sade arayüz (skill istisnası): düz panel, editoryal süs yalnız çevresinde.
// Dikey bantlar: içerik 300–1330, altyazı 1370+ (güvenli alan üst 270 / alt 250).

const cl = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
const PAPER = '#f4f1ea';
const INK = C.bg;
const ACC: Record<Accent, string> = {amber: C.amber, cyan: C.cyan, red: C.red, green: C.green};
// Krem kağıt üstünde okunur koyu tonlar.
const ACC_ON_PAPER: Record<Accent, string> = {amber: '#c27d00', cyan: '#0b7fa6', red: '#d42b3e', green: '#16884a'};
const abs = (left: number, top: number, extra: React.CSSProperties = {}): React.CSSProperties => ({position: 'absolute', left, top, ...extra});
const CHAR_ORIGIN = 189; // Character.tsx: ayak tabanının çizim orijinine uzaklığı (ölçek başına).

type P = {s: ReelShot; f: number}; // f = mutlak kare
const local = (s: ReelShot, f: number) => f - s.start;
const dur = (s: ReelShot) => s.end - s.start;

/* ---------- ortak parçalar ---------- */

const MARK: Record<'strike' | 'circle' | 'underline', string> = {
  strike: 'M-2,56 Q30,46 55,56 T102,47',
  circle: 'M52,4 C88,0 104,38 99,60 C94,96 18,102 3,70 C-5,40 14,6 58,8',
  underline: 'M0,96 Q40,104 100,93',
};
export const HandMark: React.FC<{f: number; at: number; kind: keyof typeof MARK; color: string; width?: number; children: React.ReactNode}> = ({f, at, kind, color, width = 7, children}) => {
  const p = interpolate(f - at, [0, kind === 'circle' ? 10 : 7], [0, 1], cl);
  const pad = kind === 'circle' ? {left: '-8%', top: '-35%', width: '116%', height: '170%'} : {left: '-3%', top: '0%', width: '106%', height: '100%'};
  return (
    <span style={{position: 'relative', display: 'inline-block'}}>
      {children}
      {p > 0 && (
        <svg viewBox="0 0 100 100" preserveAspectRatio="none"
          style={{position: 'absolute', ...pad, overflow: 'visible', pointerEvents: 'none', clipPath: `inset(-40% ${(1 - p) * 100}% -40% -10%)`}}>
          <path d={MARK[kind]} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
      )}
    </span>
  );
};

const Actor: React.FC<{f: number; pose: PoseName; x: number; feet?: number; scale?: number; mirror?: boolean}> = ({f, pose, x, feet = 1320, scale = 1.15, mirror}) => {
  const p = POSES[pose] ?? POSES.idle;
  return (
    <svg width={1080} height={1920} style={{position: 'absolute', inset: 0, overflow: 'visible'}}>
      <g transform={`translate(${x} ${feet - CHAR_ORIGIN * scale}) scale(${mirror ? -scale : scale} ${scale})`}>
        <Character pose={{...p, eye: p.eye * blinkAt(f, 7), bob: p.bob + Math.sin(f * 0.15) * 2.5}} />
      </g>
    </svg>
  );
};

export const Stamp: React.FC<{f: number; at: number; text: string; color: string; x: number; y: number; w?: number; rot?: number; size?: number}> = ({f, at, text, color, x, y, w, rot = -7, size = 64}) => {
  const st = stamp(f, at, rot);
  if (!st.visible) return null;
  return (
    <div style={abs(x, y, {width: w, display: 'flex', justifyContent: 'center', transform: st.transform, transformOrigin: '50% 50%'})}>
      <div style={{...HAND(size, color), padding: '0 26px', border: `6px solid ${color}`, borderRadius: '14px 22px 12px 26px', whiteSpace: 'nowrap'}}>{text}</div>
    </div>
  );
};

const Paper: React.FC<{seed: number; w: number; h: number; x: number; y: number; rot: number; f: number; at: number; color?: string; children: React.ReactNode}> = ({seed, w, h, x, y, rot, f, at, color = PAPER, children}) => {
  const st = stamp(f, at, rot);
  if (!st.visible) return null;
  return (
    <div style={abs(x, y, {transform: st.transform, transformOrigin: '50% 50%'})}>
      <TornPaper w={w} h={h} seed={seed} color={color} shadow={0.5}>{children}</TornPaper>
    </div>
  );
};

export const LogoTile: React.FC<{logo: Logo; size: number; rot?: number}> = ({logo, size, rot = 0}) => (
  <div style={{width: size, height: size, background: TILE_BG[logo], border: `${Math.max(3, size / 40)}px solid ${C.line}`, borderRadius: size * 0.17,
    display: 'flex', alignItems: 'center', justifyContent: 'center', transform: `rotate(${rot}deg)`, boxShadow: `${size / 18}px ${size / 14}px 0 rgba(0,0,0,0.5)`}}>
    <Img src={staticFile(LOGO_FILE[logo])} style={{width: size * 0.62, height: size * 0.62, objectFit: 'contain'}} />
  </div>
);

// Plan başlığı (el yazısı + elle alt çizgi). Liste / karşılaştırma / kaynak / cta planlarında.
const Title: React.FC<{text: string; f: number; at: number; color?: string; top?: number; base?: number}> = ({text, f, at, color = C.amber, top = 300, base = 104}) => {
  const size = fit(text, 940, base, 0.44, text.length > 18 ? 2 : 1);
  return (
    <div style={abs(70, top, {width: 940, textAlign: 'center', transform: stamp(f, at, -1.2).transform})}>
      <div style={{...HAND(size), textShadow: '6px 6px 0 #000'}}>{text}</div>
      <svg width={940} height={30} style={{display: 'block'}}>
        <HandPath f={f} at={at + 4} dur={8} color={color} width={7} d="M170,14 Q360,26 470,12 T770,16" len={700} />
      </svg>
    </div>
  );
};

// Kelimeleri sırayla çarptırır (kinetik tipografi).
const KineticLine: React.FC<{text: string; f: number; at: number; step?: number; style: React.CSSProperties}> = ({text, f, at, step = 3, style}) => (
  <>
    {text.split(' ').map((w, k) => {
      const t = f - at - k * step;
      if (t < 0) return <span key={k} style={{...style, opacity: 0}}>{w} </span>;
      const sc = interpolate(t, [0, 4], [1.5, 1], cl);
      return <span key={k} style={{...style, display: 'inline-block', transform: `scale(${sc})`, marginRight: '0.25em'}}>{w}</span>;
    })}
  </>
);

/* ---------- plan türleri ---------- */

const LogoShot: React.FC<P> = ({s, f}) => {
  const n = s.logolar.length;
  const size = n === 1 ? 420 : n === 2 ? 320 : 270;
  const gap = 30;
  const rowW = n * size + (n - 1) * gap;
  const top = s.metin ? 520 : 600;
  return (
    <>
      {s.alt && <div style={abs(0, 380, {width: 1080, textAlign: 'center', ...MONO(34, C.dim), ...stamp(f, s.start + 2)})}>{s.alt.toLocaleUpperCase('tr-TR')}</div>}
      <div style={abs((1080 - rowW) / 2, top, {display: 'flex', gap})}>
        {s.logolar.map((l, k) => {
          const st = stamp(f, s.start + k * 4, (k % 2 ? 1 : -1) * 4);
          const wob = Math.sin((f + k * 20) * 0.09) * 2;
          return st.visible ? <div key={l} style={{transform: `${st.transform} rotate(${wob}deg)`}}><LogoTile logo={l} size={size} /></div> : <div key={l} style={{width: size}} />;
        })}
      </div>
      {n === 1 && (
        <svg width={1080} height={1920} style={{position: 'absolute', inset: 0, pointerEvents: 'none'}}>
          <HandPath f={f} at={s.start + 6} dur={10} color={ACC[s.vurgu]} width={9} len={1900}
            d={`M560,${top - 40} C800,${top - 40} 820,${top + size + 30} 560,${top + size + 40} C290,${top + size + 50} 250,${top - 20} 520,${top - 44}`} />
        </svg>
      )}
      {s.metin && (
        <div style={abs(60, top + size + 70, {width: 960, textAlign: 'center'})}>
          <KineticLine text={s.metin} f={f} at={s.start + 6} style={{...HAND(fit(s.metin, 960, 120, 0.44)), textShadow: '6px 6px 0 #000'}} />
        </div>
      )}
    </>
  );
};

const WordShot: React.FC<P> = ({s, f}) => {
  const text = s.metin ?? '';
  const onPaper = s.i % 2 === 0;
  const lines = text.length > 12 ? 2 : 1;
  const size = fit(text, 860, 250, 0.44, lines);
  const ink = onPaper ? (s.vurgu === 'red' ? ACC_ON_PAPER.red : INK) : ACC[s.vurgu];
  const body = (
    <div style={{width: 940, textAlign: 'center'}}>
      <KineticLine text={text} f={f} at={s.start} step={3} style={{...HAND(size, ink), lineHeight: 1.05, ...(onPaper ? {} : {textShadow: '8px 8px 0 #000'})}} />
      <svg width={940} height={40} style={{display: 'block', marginTop: 6}}>
        <HandPath f={f} at={s.start + 6} dur={8} color={onPaper ? ACC_ON_PAPER[s.vurgu === 'red' ? 'red' : 'amber'] : C.text} width={10} d="M150,18 Q350,34 470,14 T800,20" len={700} />
      </svg>
    </div>
  );
  return (
    <>
      {s.alt && <div style={abs(0, 360, {width: 1080, textAlign: 'center', ...MONO(36, C.dim)})}>{s.alt.toLocaleUpperCase('tr-TR')}</div>}
      {onPaper ? (
        <Paper seed={s.start} w={1000} h={600} x={40} y={450} rot={-1.6} f={f} at={s.start}>
          <div style={{height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 30px'}}>{body}</div>
        </Paper>
      ) : (
        <div style={abs(70, 500, {height: 560, display: 'flex', alignItems: 'center'})}>{body}</div>
      )}
    </>
  );
};

const NumberShot: React.FC<P> = ({s, f}) => {
  const raw = s.metin ?? '';
  const m = raw.match(/^(\D*)(\d{1,4})(\D*)$/);
  const isYear = m && m[2].length === 4 && /^(19|20)/.test(m[2]);
  const t = local(s, f);
  const shown = m && !isYear ? `${m[1]}${Math.round(Number(m[2]) * interpolate(t, [0, 14], [0, 1], cl))}${m[3]}` : raw;
  const size = fit(raw, 900, 360, 0.6);
  const col = ACC[s.vurgu];
  return (
    <>
      <div style={abs(0, 470, {width: 1080, textAlign: 'center', ...stamp(f, s.start, -3)})}>
        <span style={{fontFamily: 'Inter', fontWeight: 800, fontSize: size, lineHeight: 1, color: col, textShadow: '12px 12px 0 #000', letterSpacing: -6}}>{shown}</span>
      </div>
      <svg width={1080} height={1920} style={{position: 'absolute', inset: 0, pointerEvents: 'none'}}>
        <HandPath f={f} at={s.start + 8} dur={10} color={C.text} width={7} len={2200}
          d="M560,430 C860,420 940,560 900,700 C850,880 300,900 190,760 C90,620 220,450 520,440" />
      </svg>
      {s.alt && (
        <div style={abs(60, 960, {width: 960, textAlign: 'center'})}>
          <KineticLine text={s.alt} f={f} at={s.start + 8} style={{...HAND(fit(s.alt, 960, 92, 0.44)), textShadow: '5px 5px 0 #000'}} />
        </div>
      )}
    </>
  );
};

const ChatShot: React.FC<P> = ({s, f}) => {
  const c = s.sohbet ?? {kullanici: '', yz: ''};
  const t = local(s, f);
  const d = dur(s);
  const typeEnd = Math.max(8, d * 0.38);
  const userChars = Math.round(c.kullanici.length * interpolate(t, [2, typeEnd], [0, 1], cl));
  const aiAt = typeEnd + 6;
  const aiWords = c.yz.split(' ');
  const aiShown = Math.round(aiWords.length * interpolate(t, [aiAt, Math.max(aiAt + 6, d * 0.88)], [0, 1], cl));
  const logo = s.logolar[0];
  return (
    <div style={abs(60, 400, {width: 960, height: 860, background: C.panel, border: `3px solid ${C.line}`, borderRadius: 32, boxShadow: '14px 18px 0 rgba(0,0,0,0.55)', overflow: 'hidden', ...stamp(f, s.start, -1)})}>
      <div style={{height: 96, borderBottom: `3px solid ${C.line}`, display: 'flex', alignItems: 'center', gap: 22, padding: '0 34px'}}>
        {logo ? <LogoTile logo={logo} size={58} /> : <div style={{...MONO(30, C.cyan)}}>YZ</div>}
        <div style={{width: 200, height: 16, borderRadius: 8, background: C.line}} />
      </div>
      <div style={{padding: '40px 36px', display: 'flex', flexDirection: 'column', gap: 34}}>
        <div style={{alignSelf: 'flex-end', maxWidth: 700, background: '#2a2a33', border: `3px solid ${C.amber}`, borderRadius: '30px 30px 8px 30px', padding: '24px 30px', ...INTER(42, C.text, 600)}}>
          {c.kullanici.slice(0, userChars)}
          {userChars < c.kullanici.length && <span style={{color: C.amber}}>|</span>}
        </div>
        {t >= typeEnd + 1 && (
          <div style={{display: 'flex', gap: 20, alignItems: 'flex-start'}}>
            {logo ? <LogoTile logo={logo} size={70} /> : <div style={{width: 70}} />}
            <div style={{maxWidth: 740, background: '#1b1b22', border: `3px solid ${C.cyan}`, borderRadius: '8px 30px 30px 30px', padding: '24px 30px', ...INTER(42, C.text, 600)}}>
              {t < aiAt ? <span style={{color: C.cyan, letterSpacing: 8}}>{'•••'.slice(0, 1 + (Math.floor(t / 4) % 3))}</span> : aiWords.slice(0, aiShown).join(' ')}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

const DocShot: React.FC<P> = ({s, f}) => {
  const t = local(s, f);
  const widths = [92, 84, 96, 70, 88, 94, 62, 90, 78];
  const hi = [2, 3, 6];
  return (
    <>
      <Paper seed={s.start + 11} w={760} h={880} x={160} y={390} rot={2} f={f} at={s.start}>
        <div style={{padding: '60px 64px'}}>
          <div style={{...INTER(fit(s.metin ?? '', 620, 52, 0.58, 2), INK), marginBottom: 40}}>{s.metin}</div>
          {widths.map((w, k) => {
            const hk = hi.indexOf(k);
            const p = hk < 0 ? 0 : interpolate(t, [5 + hk * 5, 11 + hk * 5], [0, 1], cl);
            return (
              <div key={k} style={{position: 'relative', height: 28, marginBottom: 30, width: `${w}%`}}>
                <div style={{position: 'absolute', inset: 0, borderRadius: 6, background: '#cfc9bb'}} />
                {p > 0 && <div style={{position: 'absolute', left: -8, top: -10, height: 48, width: `calc(${p * 100}% + 16px)`, background: ACC[s.vurgu === 'red' ? 'red' : 'amber'], opacity: 0.55, borderRadius: 4, transform: 'rotate(-0.6deg)'}} />}
              </div>
            );
          })}
        </div>
      </Paper>
      {s.logolar[0] && <div style={abs(820, 340, {...stamp(f, s.start + 4, 8)})}><LogoTile logo={s.logolar[0]} size={150} rot={8} /></div>}
      {s.alt && <Stamp f={f} at={s.start + Math.min(18, Math.round(dur(s) * 0.5))} text={s.alt.toLocaleUpperCase('tr-TR')} color={C.red} x={60} y={900} w={960} rot={-9} size={fit(s.alt, 760, 96, 0.44)} />}
    </>
  );
};

const CharShot: React.FC<P> = ({s, f}) => {
  const text = s.metin ?? '';
  const size = fit(text, 500, 86, 0.44, text.length > 14 ? 2 : 1);
  return (
    <>
      <Actor f={f} pose={s.poz ?? 'talk'} x={370} feet={1330} scale={1.85} />
      <Paper seed={s.start + 5} w={560} h={300} x={455} y={360} rot={3} f={f} at={s.start + 4}>
        <div style={{height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '0 34px'}}>
          <div style={HAND(size, s.vurgu === 'red' ? ACC_ON_PAPER.red : INK)}>{text}</div>
        </div>
      </Paper>
      {local(s, f) >= 4 && (
        <svg width={1080} height={1920} style={{position: 'absolute', inset: 0}}>
          <path d="M560,650 L520,740 L620,655 Z" fill={PAPER} />
        </svg>
      )}
    </>
  );
};

const WarnShot: React.FC<P> = ({s, f}) => {
  const t = local(s, f);
  const text = (s.metin ?? '').toLocaleUpperCase('tr-TR');
  const size = fit(text, 820, 180, 0.46);
  return (
    <>
      <div style={abs(0, 0, {width: 1080, height: 1920, background: C.red, opacity: interpolate(t, [0, 4], [0.55, 0], cl)})} />
      {s.logolar.length > 0 && (
        <div style={abs(0, 400, {width: 1080, display: 'flex', justifyContent: 'center', gap: 30, opacity: 0.55})}>
          {s.logolar.map((l) => <LogoTile key={l} logo={l} size={200} />)}
        </div>
      )}
      <Stamp f={f} at={s.start + 1} text={text} color={C.red} x={60} y={s.logolar.length ? 650 : 560} w={960} rot={-8} size={size} />
      {s.alt && (
        <div style={abs(60, s.logolar.length ? 960 : 900, {width: 960, textAlign: 'center', ...stamp(f, s.start + 7)})}>
          <span style={{...INTER(fit(s.alt, 960, 58, 0.58, 2), C.text), textShadow: '4px 4px 0 #000'}}>{s.alt}</span>
        </div>
      )}
    </>
  );
};

const Compare: React.FC<P> = ({s, f}) => {
  const k = s.karsilastirma ?? {yanlis: '', dogru: ''};
  const goodAt = s.start + Math.round(dur(s) * 0.45);
  const sz = (t: string) => fit(t, 780, 48, 0.58, t.length > 26 ? 2 : 1);
  const y0 = s.metin ? 560 : 440;
  return (
    <>
      {s.metin && <Title text={s.metin} f={f} at={s.start} />}
      <Paper seed={s.start} w={920} h={290} x={80} y={y0} rot={-1.6} f={f} at={s.start + 2}>
        <div style={{padding: '30px 46px'}}>
          <div style={HAND(64, ACC_ON_PAPER.red)}>✗ böyle değil</div>
          <div style={INTER(sz(k.yanlis), INK)}><HandMark f={f} at={goodAt + 3} kind="strike" color={C.red}>{k.yanlis}</HandMark></div>
        </div>
      </Paper>
      <Paper seed={s.start + 3} w={920} h={290} x={90} y={y0 + 330} rot={1.4} f={f} at={goodAt}>
        <div style={{padding: '30px 46px'}}>
          <div style={HAND(64, ACC_ON_PAPER.green)}>✓ böyle</div>
          <div style={INTER(sz(k.dogru), INK)}>{k.dogru}</div>
        </div>
      </Paper>
    </>
  );
};

const Source: React.FC<P> = ({s, f}) => {
  const a = s.alinti ?? {metin: '', kaynakAdi: ''};
  const size = fit(a.metin, 800, 50, 0.55, a.metin.length > 30 ? 3 : 1);
  const lines = Math.max(1, Math.ceil((a.metin.length * size * 0.55) / 800));
  const ph = 160 + lines * size * 1.25 + 120;
  const y0 = s.metin ? 580 : 470;
  return (
    <>
      {s.metin && <Title text={s.metin} f={f} at={s.start} color={C.cyan} />}
      <Paper seed={s.start} w={920} h={ph} x={80} y={y0} rot={-1.2} f={f} at={s.start + 2} color={C.panel}>
        <div style={{padding: '50px 56px'}}>
          <div style={{...HAND(130, C.cyan), lineHeight: 0.6, height: 54}}>“</div>
          <KineticLine text={a.metin} f={f} at={s.start + 4} step={1} style={INTER(size, C.text, 600)} />
          <div style={{...MONO(30, C.cyan), marginTop: 34}}>
            <HandMark f={f} at={s.start + Math.round(dur(s) * 0.55)} kind="circle" color={C.amber} width={5}>— {a.kaynakAdi.toLocaleUpperCase('tr-TR')}</HandMark>
          </div>
        </div>
      </Paper>
      <Stamp f={f} at={s.start + 6} text="KAYNAK" color={C.cyan} x={690} y={y0 - 60} rot={6} size={56} />
    </>
  );
};

const ListShot: React.FC<P> = ({s, f}) => (
  <>
    {s.metin && <Title text={s.metin} f={f} at={s.start} color={C.green} />}
    {s.maddeler.slice(0, 3).map((m, i) => {
      const size = fit(m.metin, 700, 52, 0.58);
      return (
        <Paper key={i} seed={s.start + i * 7} w={900} h={190} x={90 + (i % 2) * 10} y={(s.metin ? 580 : 460) + i * 228} rot={i % 2 ? 1.6 : -1.8} f={f} at={m.at}>
          <div style={{display: 'flex', alignItems: 'center', gap: 30, height: '100%', padding: '0 44px'}}>
            <div style={{...HAND(100, ACC_ON_PAPER.amber), width: 70, textAlign: 'center'}}>{i + 1}</div>
            <div style={INTER(size, INK)}>{m.metin}</div>
          </div>
        </Paper>
      );
    })}
  </>
);

const CTA_TEXT: Record<CtaType, string> = {takip: 'takip et', 'kaydet-paylas': 'kaydet · paylaş', soru: 'yorumlara yaz'};
const Cta: React.FC<P & {cta: CtaType; handle: string}> = ({s, f, cta, handle}) => {
  const at = s.start + 8;
  return (
    <>
      {s.metin && <Title text={s.metin} f={f} at={s.start} />}
      <Paper seed={s.start} w={780} h={200} x={150} y={600} rot={-2.2} f={f} at={s.start + 4}>
        <div style={{height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center'}}>
          <div style={HAND(90, INK)}><HandMark f={f} at={at} kind="underline" color={C.amber}>{CTA_TEXT[cta]}</HandMark></div>
          {cta === 'takip' && <div style={MONO(34, '#5a5a62')}>{handle}</div>}
        </div>
      </Paper>
      <Actor f={f} pose={s.poz ?? 'cheer'} x={540} feet={1330} scale={1.0} />
    </>
  );
};

export const ShotView: React.FC<P & {cta: CtaType; handle: string}> = (props) => {
  switch (props.s.gorsel) {
    case 'logo': return <LogoShot {...props} />;
    case 'kelime': return <WordShot {...props} />;
    case 'sayi': return <NumberShot {...props} />;
    case 'sohbet': return <ChatShot {...props} />;
    case 'belge': return <DocShot {...props} />;
    case 'karakter': return <CharShot {...props} />;
    case 'uyari': return <WarnShot {...props} />;
    case 'karsilastirma': return <Compare {...props} />;
    case 'kaynak': return <Source {...props} />;
    case 'liste': return <ListShot {...props} />;
    case 'cta': return <Cta {...props} />;
  }
};

/* ---------- kamera: giriş + yavaş itiş + konuşmadaki vurgu kelimelerinde vuruş ---------- */

const isCaps = (w: string) => /^[A-ZÇĞİÖŞÜ0-9'’.,!?%]{3,}$/.test(w);
const ENTERS = ['slam', 'whip', 'punch', 'drop'] as const;

export const shotCamera = (s: ReelShot, f: number, words: ReelWord[]): React.CSSProperties => {
  const t = f - s.start;
  const dir = s.i % 2 ? 1 : -1;
  const kind = s.gorsel === 'uyari' ? 'slam' : ENTERS[s.i % ENTERS.length];
  let x = 0, y = 0, sc = 1, rot = 0, blur = 0;
  if (kind === 'slam') {
    sc = interpolate(t, [0, 5], [1.35, 1], cl);
    rot = interpolate(t, [0, 5], [dir * 3, 0], cl);
    if (t >= 5 && t < 12) {
      const a = interpolate(t, [5, 12], [14, 0], cl);
      x = (rnd(f * 3.1) - 0.5) * a * 2;
      y = (rnd(f * 7.7) - 0.5) * a * 2;
    }
  } else if (kind === 'whip') {
    x = interpolate(t, [0, 6], [dir * 760, 0], {...cl, easing: (v) => 1 - (1 - v) ** 3});
    blur = interpolate(t, [0, 6], [16, 0], cl);
  } else if (kind === 'punch') {
    sc = interpolate(t, [0, 6], [0.8, 1], {...cl, easing: (v) => 1 - (1 - v) ** 3});
  } else {
    y = interpolate(t, [0, 6], [-300, 0], {...cl, easing: (v) => 1 - (1 - v) ** 3});
    rot = interpolate(t, [0, 6], [dir * -5, 0], cl);
  }
  // Yavaş itiş: plan boyunca %4.
  sc *= 1 + 0.04 * Math.min(1, t / Math.max(1, s.end - s.start));
  // BÜYÜK HARF kelime söylenince kısa vuruş.
  for (const w of words) {
    if (w.s < s.start + 6 || w.s >= s.end || !isCaps(w.w)) continue;
    const d = f - w.s;
    if (d >= 0 && d < 7) sc *= 1 + 0.045 * (1 - d / 7);
  }
  return {transform: `translate(${x}px, ${y}px) scale(${sc}) rotate(${rot}deg)`, transformOrigin: '540px 820px', filter: blur ? `blur(${blur}px)` : undefined};
};

// Arka plan hareketi: kayan noktalı ızgara (plan başına yön değişir), düşük kontrast.
export const BgDots: React.FC<{f: number; i: number}> = ({f, i}) => {
  const ox = ((f * (i % 2 ? 1.2 : -1.2)) % 60 + 60) % 60;
  const oy = ((f * 0.6) % 60 + 60) % 60;
  return (
    <svg width={1080} height={1920} style={{position: 'absolute', inset: 0, opacity: 0.55}}>
      <defs>
        <pattern id={`dots-${i}`} width={60} height={60} patternUnits="userSpaceOnUse" x={ox} y={oy}>
          <circle cx={30} cy={30} r={2.4} fill={C.line} />
        </pattern>
      </defs>
      <rect width={1080} height={1920} fill={`url(#dots-${i})`} />
    </svg>
  );
};

// Altyazı: 3 kelimelik öbek, konuşulan kelime amber; BÜYÜK HARF kelimeler amber alt çizgili.
export const Captions: React.FC<{f: number; words: ReelWord[]}> = ({f, words}) => {
  const chunks: ReelWord[][] = [];
  let cur0: ReelWord[] = [];
  words.forEach((w) => {
    if (cur0.length && (w.b || cur0.length === 3)) (chunks.push(cur0), (cur0 = []));
    cur0.push(w);
    if (/[.?!…]$/.test(w.w)) (chunks.push(cur0), (cur0 = []));
  });
  if (cur0.length) chunks.push(cur0);
  const idx = chunks.findIndex((c, i) => f >= c[0].s - 1 && f < (chunks[i + 1]?.[0].s ?? c[c.length - 1].e + 12));
  if (idx < 0) return null;
  const cur = chunks[idx];
  const text = cur.map((w) => w.w).join(' ');
  const size = fit(text, 940, 62, 0.6);
  const pop = interpolate(f - cur[0].s, [-1, 3], [1.12, 1], cl);
  return (
    <div style={abs(70, 1385, {width: 940, textAlign: 'center', transform: `scale(${pop})`})}>
      {cur.map((w, i) => {
        const on = f >= w.s && f < w.e + 2;
        return (
          <span key={i} style={{...INTER(size, on ? C.amber : C.text), textShadow: '4px 4px 0 #000, -2px -2px 0 #000', marginRight: 14,
            textDecoration: isCaps(w.w) ? `underline ${C.amber} 5px` : 'none', textUnderlineOffset: 10}}>{w.w}</span>
        );
      })}
    </div>
  );
};
