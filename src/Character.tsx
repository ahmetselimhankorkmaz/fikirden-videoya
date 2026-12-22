import React from 'react';
import {C} from './theme';

type V = {x: number; y: number};
export type Limb = {a1: number; a2: number} | {tx: number; ty: number};
export type Mouth = 'smile' | 'grin' | 'flat' | 'o' | 'sad' | 'talk';

export type Pose = {
  lean: number; // torso lean, deg, + = forward
  headTilt: number;
  look: number; // -1..1 face shift (3/4 look)
  lookY: number; // -1 up .. 1 down
  eye: number; // 0..1.15
  brow: number; // -1 angry .. 1 surprised
  mouth: Mouth;
  talk: number; // 0..1 mouth opening for 'talk'
  spread: number; // shoulder half width
  armF: Limb;
  armB: Limb;
  legF: Limb;
  legB: Limb;
  armScale: number;
  legScale: number;
  bob: number;
};

export const PALETTE = {
  skin: '#e2b690',
  skinShade: '#c99873',
  hoodie: '#4b5379', // sweatshirt (lacivert-gri)
  hoodieDark: '#343a5c',
  collar: '#5d6690',
  pants: '#b6b9c6',
  pantsShade: '#9a9dab',
  hair: '#27252d',
  hairHi: '#4d4a59',
  white: '#f3f1ec',
  ink: '#16161c',
};

// Görünüm (opsiyonel). Verilmezse MAIN_LOOK = ana karakter, çizim birebir aynı kalır.
// Aynı rig/poz sistemi; yalnızca renkler, saç biçimi ve aksesuarlar değişir.
export type HairStyle = 'main' | 'curly' | 'long' | 'none';
export type Appearance = {
  skin: string; skinShade: string;
  top: string; topDark: string; collar: string; // üst giysi
  pants: string; pantsShade: string;
  hair: string; hairHi: string; hairStyle: HairStyle;
  sole: string; // ayakkabı tabanı
  tee: boolean; // yakada beyaz tişört V'si
  zipper: boolean; // fermuar çizgisi + çekmece
  glasses?: boolean; beard?: boolean; beanie?: string; // bere rengi
};
export const MAIN_LOOK: Appearance = {
  skin: PALETTE.skin, skinShade: PALETTE.skinShade,
  top: PALETTE.hoodie, topDark: PALETTE.hoodieDark, collar: PALETTE.collar,
  pants: PALETTE.pants, pantsShade: PALETTE.pantsShade,
  hair: PALETTE.hair, hairHi: PALETTE.hairHi, hairStyle: 'main',
  sole: C.amber, tee: true, zipper: true,
};

const rad = (d: number) => (d * Math.PI) / 180;
const rot = (p: V, deg: number): V => {
  const r = rad(deg);
  return {x: p.x * Math.cos(r) - p.y * Math.sin(r), y: p.x * Math.sin(r) + p.y * Math.cos(r)};
};

function solve(anchor: V, limb: Limb, L1: number, L2: number, bend: number): [V, V, V] {
  if ('tx' in limb) {
    const dx = limb.tx - anchor.x, dy = limb.ty - anchor.y;
    const dRaw = Math.hypot(dx, dy) || 0.01;
    let l1 = L1, l2 = L2;
    if (dRaw > l1 + l2 - 3) {
      const k = (dRaw * 1.04) / (l1 + l2);
      l1 *= k; l2 *= k;
    }
    const d = dRaw;
    const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    const ux = dx / d, uy = dy / d;
    const joint = {x: anchor.x + ux * a + (uy * h) * bend, y: anchor.y + uy * a - (ux * h) * bend};
    return [anchor, joint, {x: limb.tx, y: limb.ty}];
  }
  const A1 = rad(limb.a1), A2 = rad(limb.a1 + limb.a2);
  const j = {x: anchor.x + L1 * Math.sin(A1), y: anchor.y + L1 * Math.cos(A1)};
  return [anchor, j, {x: j.x + L2 * Math.sin(A2), y: j.y + L2 * Math.cos(A2)}];
};

const Face: React.FC<{p: Pose; a?: Appearance}> = ({p, a = MAIN_LOOK}) => {
  const fx = p.look * 22;
  const fy = p.lookY * 6;
  const e = p.eye;
  const eyeRy = Math.max(0, 12.5 * e);
  const closed = e < 0.14;
  const eyeX = (s: number) => fx + s * 25;
  const brow = (s: number) => {
    const out = -34 - p.brow * 5 + fy;
    const inn = -34 - p.brow * 12 + fy;
    return `${fx + s * 40},${out + (p.brow < 0 ? 0 : 0)} ${fx + s * 13},${inn}`;
  };
  return (
    <g>
      {/* cheeks */}
      <circle cx={fx - 38} cy={20 + fy} r={8} fill="#d9806a" opacity={0.22} />
      <circle cx={fx + 38} cy={20 + fy} r={8} fill="#d9806a" opacity={0.22} />
      {/* nose */}
      {a.beard && (
        <path
          d={`M ${fx - 50} 6 C ${fx - 48} 50 ${fx - 24} 64 ${fx} 64 C ${fx + 24} 64 ${fx + 48} 50 ${fx + 50} 6 C ${fx + 42} 30 ${fx + 26} 44 ${fx} 44 C ${fx - 26} 44 ${fx - 42} 30 ${fx - 50} 6 Z`}
          fill={a.hair}
        />
      )}
      {a.beard && <path d={`M ${fx - 15} 24 Q ${fx} 16 ${fx + 15} 24`} stroke={a.hair} strokeWidth={6} strokeLinecap="round" fill="none" />}
      <path d={`M ${fx + 3} 4 Q ${fx + 11} 15 ${fx + 1} 17`} stroke={a.skinShade} strokeWidth={4.5} strokeLinecap="round" fill="none" />
      {/* brows */}
      <polyline points={brow(-1)} stroke={a.hair} strokeWidth={7} strokeLinecap="round" fill="none" />
      <polyline points={brow(1)} stroke={a.hair} strokeWidth={7} strokeLinecap="round" fill="none" />
      {/* eyes */}
      {[-1, 1].map((s) =>
        closed ? (
          <line key={s} x1={eyeX(s) - 10} y1={-4 + fy} x2={eyeX(s) + 10} y2={-4 + fy} stroke={PALETTE.ink} strokeWidth={6} strokeLinecap="round" />
        ) : (
          <g key={s}>
            <ellipse cx={eyeX(s)} cy={-4 + fy} rx={9.5} ry={eyeRy} fill={PALETTE.ink} />
            <circle cx={eyeX(s) + 3.5} cy={-4 + fy - eyeRy * 0.35} r={Math.min(3.4, eyeRy * 0.3)} fill="#fff" />
          </g>
        ),
      )}
      {a.glasses && (
        <g stroke={PALETTE.ink} strokeWidth={4.5} fill="none">
          <circle cx={eyeX(-1)} cy={-4 + fy} r={19} />
          <circle cx={eyeX(1)} cy={-4 + fy} r={19} />
          <line x1={eyeX(-1) + 19} y1={-6 + fy} x2={eyeX(1) - 19} y2={-6 + fy} />
        </g>
      )}
      {/* mouth */}
      <g transform={`translate(${fx} ${30 + fy})`}>
        {p.mouth === 'smile' && <path d="M -15 -2 Q 0 13 15 -2" stroke={PALETTE.ink} strokeWidth={5.5} strokeLinecap="round" fill="none" />}
        {p.mouth === 'grin' && <path d="M -19 -4 Q 0 28 19 -4 Z" fill={PALETTE.ink} />}
        {p.mouth === 'flat' && <line x1={-11} y1={2} x2={11} y2={2} stroke={PALETTE.ink} strokeWidth={5.5} strokeLinecap="round" />}
        {p.mouth === 'sad' && <path d="M -13 8 Q 0 -5 13 8" stroke={PALETTE.ink} strokeWidth={5.5} strokeLinecap="round" fill="none" />}
        {p.mouth === 'o' && <ellipse cx={0} cy={4} rx={8} ry={10} fill={PALETTE.ink} />}
        {p.mouth === 'talk' && <ellipse cx={0} cy={3} rx={9.5} ry={3 + 10 * p.talk} fill={PALETTE.ink} />}
      </g>
    </g>
  );
};

const MAIN_HAIR = 'M -55 -12 C -62 -36 -58 -64 -34 -74 C -26 -92 -8 -84 -3 -77 C 8 -94 26 -86 31 -75 C 52 -66 62 -36 55 -12 C 54 -24 50 -33 44 -39 C 30 -51 10 -43 -6 -48 C -22 -53 -40 -45 -46 -33 C -51 -26 -54 -19 -55 -12 Z';
const CURLS = Array.from({length: 11}).map((_, i) => {
  const t = ((-172 + i * 16.4) * Math.PI) / 180;
  return {x: 57 * Math.cos(t), y: 60 * Math.sin(t) - 4};
});

export const Head: React.FC<{p: Pose; a?: Appearance}> = ({p, a = MAIN_LOOK}) => (
  <g>
          {a.hairStyle === 'long' && (
            <path d="M -60 -20 C -66 -72 -30 -90 0 -90 C 30 -90 66 -72 60 -20 L 66 72 Q 52 84 38 70 L 40 0 L -40 0 L -38 70 Q -52 84 -66 72 Z" fill={a.hair} />
          )}
          <circle cx={-54} cy={6} r={12} fill={a.skinShade} />
          <circle cx={54} cy={6} r={12} fill={a.skinShade} />
          <ellipse cx={0} cy={0} rx={55} ry={60} fill={a.skin} />
          {a.hairStyle === 'main' && !a.beanie && (
            <>
              <path d={MAIN_HAIR} fill={a.hair} stroke={a.hairHi} strokeWidth={2.5} strokeLinejoin="round" />
              <ellipse cx={-52} cy={0} rx={6} ry={15} fill={a.hair} opacity={0.28} />
              <ellipse cx={52} cy={0} rx={6} ry={15} fill={a.hair} opacity={0.28} />
              <path d="M -30 -70 Q -18 -80 -8 -70 M 8 -72 Q 20 -82 30 -70 M -42 -52 Q -36 -62 -26 -60" stroke={a.hairHi} strokeWidth={4} strokeLinecap="round" fill="none" />
            </>
          )}
          {a.hairStyle === 'curly' && (
            <g fill={a.hair}>
              <ellipse cx={0} cy={-46} rx={50} ry={24} />
              {CURLS.map((c, i) => <circle key={i} cx={c.x} cy={c.y} r={15} />)}
              {CURLS.slice(2, 9).map((c, i) => <circle key={'h' + i} cx={c.x * 0.8} cy={c.y * 0.8 - 4} r={5} fill={a.hairHi} />)}
            </g>
          )}
          {a.hairStyle === 'long' && (
            <>
              <path d="M -57 -8 C -62 -52 -40 -80 0 -80 C 40 -80 62 -52 57 -8 C 50 -36 30 -52 6 -54 C -12 -42 -34 -34 -57 -8 Z" fill={a.hair} stroke={a.hairHi} strokeWidth={2.5} strokeLinejoin="round" />
              <path d="M -59 -16 L -45 -22 L -44 64 L -61 68 Z M 59 -16 L 45 -22 L 44 64 L 61 68 Z" fill={a.hair} />
              <path d="M -20 -70 Q -6 -76 6 -64" stroke={a.hairHi} strokeWidth={4} strokeLinecap="round" fill="none" />
            </>
          )}
          {a.beanie && (
            <>
              <ellipse cx={-52} cy={0} rx={6} ry={15} fill={a.hair} opacity={0.7} />
              <ellipse cx={52} cy={0} rx={6} ry={15} fill={a.hair} opacity={0.7} />
              <path d="M -57 -24 C -60 -74 -30 -98 0 -98 C 30 -98 60 -74 57 -24 Z" fill={a.beanie} />
              <rect x={-61} y={-36} width={122} height={24} rx={11} fill={a.beanie} stroke={PALETTE.ink} strokeOpacity={0.25} strokeWidth={3} />
              {[-40, -20, 0, 20, 40].map((x) => <line key={x} x1={x} y1={-32} x2={x} y2={-16} stroke={PALETTE.ink} strokeOpacity={0.22} strokeWidth={3} strokeLinecap="round" />)}
            </>
          )}
          <Face p={p} a={a} />
  </g>
);

// handProp: ön elin bağlantı noktasına takılan nesne (ör. baget); yerel +x ön kol yönünde.
export const Character: React.FC<{pose: Pose; frame?: number; appearance?: Appearance; handProp?: React.ReactNode}> = ({pose: p, appearance, handProp}) => {
  const a = appearance ?? MAIN_LOOK;
  const {lean, spread} = p;
  const AL1 = 66 * p.armScale, AL2 = 62 * p.armScale;
  const LL1 = 80 * p.legScale, LL2 = 78 * p.legScale;
  const shF = rot({x: spread, y: -104}, lean);
  const shB = rot({x: -spread, y: -104}, lean);
  const hipF = {x: spread * 0.5, y: 6};
  const hipB = {x: -spread * 0.5, y: 6};
  const armF = solve(shF, p.armF, AL1, AL2, -1);
  const armB = solve(shB, p.armB, AL1, AL2, -1);
  const legF = solve(hipF, p.legF, LL1, LL2, 1);
  const legB = solve(hipB, p.legB, LL1, LL2, 1);

  const Arm = ({pts, shade}: {pts: [V, V, V]; shade?: boolean}) => (
    <g>
      <polyline
        points={pts.map((q) => `${q.x},${q.y}`).join(' ')}
        stroke={shade ? a.topDark : a.top} strokeWidth={25} strokeLinecap="round" strokeLinejoin="round" fill="none"
      />
      <circle cx={pts[2].x} cy={pts[2].y} r={13.5} fill={shade ? a.skinShade : a.skin} />
    </g>
  );
  const Leg = ({pts, shade}: {pts: [V, V, V]; shade?: boolean}) => (
    <g>
      <polyline
        points={pts.map((q) => `${q.x},${q.y}`).join(' ')}
        stroke={shade ? a.pantsShade : a.pants} strokeWidth={27} strokeLinecap="round" strokeLinejoin="round" fill="none"
      />
      <ellipse cx={pts[2].x + 11} cy={pts[2].y + 13} rx={23} ry={4.5} fill={a.sole} />
      <ellipse cx={pts[2].x + 11} cy={pts[2].y + 7} rx={23} ry={12} fill={shade ? '#d9d7d2' : PALETTE.white} />
    </g>
  );

  return (
    <g transform={`translate(0 ${p.bob})`}>
      <Leg pts={legB} shade />
      <Leg pts={legF} />
      <Arm pts={armB} shade />
      <ellipse cx={0} cy={6} rx={46} ry={27} fill={a.pants} />
      <g transform={`rotate(${lean})`}>
        <rect x={-46} y={-138} width={92} height={152} rx={40} fill={a.top} />
        <rect x={-46} y={-6} width={92} height={20} rx={10} fill={a.topDark} />
        {/* beyaz tişört V */}
        {a.tee && <path d="M -13 -134 L 0 -96 L 13 -134 Z" fill={PALETTE.white} />}
        {/* dik yaka */}
        <path d="M -34 -128 Q 0 -112 34 -128 L 30 -146 Q 0 -134 -30 -146 Z" fill={a.collar} />
        {a.tee && <path d="M -13 -134 L 0 -96 L 13 -134" stroke={a.topDark} strokeWidth={4} fill="none" strokeLinejoin="round" />}
        {a.zipper && <line x1={0} y1={-96} x2={0} y2={-52} stroke={a.topDark} strokeWidth={4} strokeLinecap="round" />}
        {a.zipper && <rect x={-5} y={-100} width={10} height={16} rx={4} fill={C.amber} />}
        {/* head */}
        <g transform={`translate(0 -184) rotate(${p.headTilt} 0 58)`}>
          <Head p={p} a={a} />
        </g>
      </g>
      <Arm pts={armF} />
      {handProp && (
        <g transform={`translate(${armF[2].x} ${armF[2].y}) rotate(${(Math.atan2(armF[2].y - armF[1].y, armF[2].x - armF[1].x) * 180) / Math.PI})`}>{handProp}</g>
      )}
    </g>
  );
};

/* ---------- pose kütüphanesi ---------- */
const base: Pose = {
  lean: 0, headTilt: 0, look: 0.25, lookY: 0, eye: 1, brow: 0, mouth: 'smile', talk: 0, spread: 36,
  armF: {a1: 9, a2: 14}, armB: {a1: -9, a2: -14}, legF: {a1: 4, a2: -2}, legB: {a1: -4, a2: 2},
  armScale: 1, legScale: 1, bob: 0,
};
const mk = (o: Partial<Pose>): Pose => ({...base, ...o});

export const POSES: Record<string, Pose> = {
  idle: mk({}),
  talk: mk({mouth: 'talk', talk: 0.8, brow: 0.25, look: 0.35, armF: {a1: 82, a2: 38}, armB: {a1: -9, a2: -14}, headTilt: -3}),
  point: mk({lean: 5, look: 0.9, brow: 0.2, armF: {a1: 92, a2: 2}, armB: {a1: -10, a2: -14}, legF: {a1: 8, a2: -4}, legB: {a1: -10, a2: 0}}),
  think: mk({headTilt: 7, look: 0.7, lookY: -0.8, brow: 0.5, mouth: 'flat', armF: {tx: 22, ty: -122}, armB: {a1: -12, a2: -18}, lean: -2}),
  shrug: mk({headTilt: -7, brow: 1, mouth: 'flat', look: 0.1, armF: {a1: 52, a2: 100}, armB: {a1: -52, a2: -100}}),
  cheer: mk({mouth: 'grin', brow: 0.7, look: 0.1, armF: {a1: 152, a2: 8}, armB: {a1: -152, a2: -8}, legF: {a1: 16, a2: -6}, legB: {a1: -16, a2: 6}, bob: -10}),
  read: mk({headTilt: 8, look: 0.85, lookY: 0.9, brow: 0.3, mouth: 'flat', lean: 4, armF: {tx: 112, ty: -36}, armB: {a1: -10, a2: -16}}),
  // oturma (kalça = koltuk yüzeyi; ayaklar kalçanın ~95 birim altında), klavye, endişe, şok, yorgun, özgüven
  sit: mk({legF: {a1: 84, a2: -84}, legB: {a1: 78, a2: -78}, armF: {a1: 40, a2: 50}, armB: {a1: 30, a2: 40}}),
  type: mk({lean: 6, look: 0.8, lookY: 0.6, mouth: 'flat', brow: 0.2, armF: {tx: 118, ty: -22}, armB: {tx: 92, ty: -18}}),
  worried: mk({headTilt: -4, look: 0.15, brow: 0.75, eye: 0.95, mouth: 'sad', armF: {tx: 30, ty: -40}, armB: {a1: -10, a2: -20}, lean: -2}),
  shock: mk({lean: -6, brow: 1, eye: 1.15, mouth: 'o', look: 0.7, armF: {a1: 60, a2: 70}, armB: {a1: -40, a2: -60}, bob: -4}),
  tired: mk({lean: 12, headTilt: 10, look: 0.5, lookY: 0.6, eye: 0.55, brow: 0.4, mouth: 'sad', armF: {a1: 14, a2: 6}, armB: {a1: -4, a2: -4}}),
  proud: mk({lean: -3, look: 0.25, brow: 0.35, mouth: 'smile', armF: {tx: 52, ty: -6}, armB: {tx: -52, ty: -6}}),
  fall: mk({lean: 40, headTilt: 0, mouth: 'o', eye: 1.15, brow: 1, look: 0.6, armF: {a1: 100, a2: 30}, armB: {a1: -125, a2: -25}, legF: {a1: 38, a2: -40}, legB: {a1: -28, a2: -10}}),
};

export const lerpLimb = (a: Limb, b: Limb, t: number): Limb => {
  if ('a1' in a && 'a1' in b) return {a1: a.a1 + (b.a1 - a.a1) * t, a2: a.a2 + (b.a2 - a.a2) * t};
  if ('tx' in a && 'tx' in b) return {tx: a.tx + (b.tx - a.tx) * t, ty: a.ty + (b.ty - a.ty) * t};
  return t < 0.5 ? a : b;
};
const fk = (anchor: V, l: Limb, L1: number, L2: number): V => {
  if ('tx' in l) return {x: l.tx, y: l.ty};
  const A1 = rad(l.a1), A2 = rad(l.a1 + l.a2);
  return {x: anchor.x + L1 * Math.sin(A1) + L2 * Math.sin(A2), y: anchor.y + L1 * Math.cos(A1) + L2 * Math.cos(A2)};
};
const mixLimb = (la: Limb, lb: Limb, aa: V, ab: V, lenA: number[], lenB: number[], t: number): Limb => {
  if (('a1' in la && 'a1' in lb) || ('tx' in la && 'tx' in lb)) return lerpLimb(la, lb, t);
  const pa = fk(aa, la, lenA[0], lenA[1]);
  const pb = fk(ab, lb, lenB[0], lenB[1]);
  return {tx: pa.x + (pb.x - pa.x) * t, ty: pa.y + (pb.y - pa.y) * t};
};
export const lerpPose = (a: Pose, b: Pose, t: number): Pose => {
  const n = (x: number, y: number) => x + (y - x) * t;
  const g = (p: Pose) => ({
    shF: rot({x: p.spread, y: -104}, p.lean), shB: rot({x: -p.spread, y: -104}, p.lean),
    hipF: {x: p.spread * 0.5, y: 6}, hipB: {x: -p.spread * 0.5, y: 6},
    arm: [66 * p.armScale, 62 * p.armScale], leg: [80 * p.legScale, 78 * p.legScale],
  });
  const ga = g(a), gb = g(b);
  return {
    lean: n(a.lean, b.lean), headTilt: n(a.headTilt, b.headTilt), look: n(a.look, b.look), lookY: n(a.lookY, b.lookY),
    eye: n(a.eye, b.eye), brow: n(a.brow, b.brow), mouth: t < 0.5 ? a.mouth : b.mouth, talk: n(a.talk, b.talk),
    spread: n(a.spread, b.spread),
    armF: mixLimb(a.armF, b.armF, ga.shF, gb.shF, ga.arm, gb.arm, t),
    armB: mixLimb(a.armB, b.armB, ga.shB, gb.shB, ga.arm, gb.arm, t),
    legF: mixLimb(a.legF, b.legF, ga.hipF, gb.hipF, ga.leg, gb.leg, t),
    legB: mixLimb(a.legB, b.legB, ga.hipB, gb.hipB, ga.leg, gb.leg, t),
    armScale: n(a.armScale, b.armScale), legScale: n(a.legScale, b.legScale), bob: n(a.bob, b.bob),
  };
};
export const blinkAt = (f: number, offset = 0) => {
  const m = (f + offset) % 96;
  return m < 5 ? [1, 0.45, 0.05, 0.45, 1][m] : 1;
};
