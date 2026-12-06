/**
 * Doodle avatar generator.
 *
 *   bun run avatars            # (re)writes public/avatars/<id>.svg for every person in AVATARS
 *
 * Every avatar is a hand-drawn-looking SVG doodle: wobbly ink strokes, a
 * scribbled hairstyle, a face and a few extras. The look is derived only from
 * the seed string, so the same id always gives the same doodle and a new
 * person gets a new one by adding a line below. These are original cartoon
 * characters, not likenesses of anyone.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

type HairStyle = 'spiky' | 'curly' | 'beanie' | 'swoop' | 'headphones' | 'bun';

// `hair` pins a style when two seeds would otherwise land on the same one.
const AVATARS: { id: string; seed: string; hair?: HairStyle }[] = [
  { id: 'dawnofdedsec', seed: 'DawnOfDedSec' },
  { id: 'dashutosh04', seed: 'dashutosh04' },
  { id: 'opsiialpha', seed: 'opsiialpha' },
  { id: 'res-abhay', seed: 'res-abhay' },
  { id: 'res-pritam', seed: 'res-pritam', hair: 'curly' },
];

const OUT = resolve(import.meta.dir, '..', '..', 'public', 'avatars');
const INK = '#1c1e26';
// Studio palette (violet, pink, orange) plus friendly pastels.
const BACKGROUNDS = ['#c4b5fd', '#f9a8d4', '#fdba74', '#93c5fd', '#86efac', '#fde68a', '#a5f3fc'];
const SKINS = ['#fff1e0', '#ffe0c7', '#f6c9a3', '#e0a77e', '#b97f5a', '#8d5a3b'];
const HAIRS = ['#1c1e26', '#4b2e1e', '#8b5cf6', '#ec4899', '#f97316', '#2563eb', '#a16207'];
const ACCENTS = ['#8b5cf6', '#ec4899', '#f97316', '#06b6d4', '#22c55e'];

/* ---------- deterministic randomness ---------- */
function hash(s: string): number {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}
function rng(seed: string) {
  let a = hash(seed);
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (lo: number, hi: number) => lo + next() * (hi - lo),
    pick: <T,>(xs: T[]) => xs[Math.floor(next() * xs.length)],
    chance: (p: number) => next() < p,
  };
}
type R = ReturnType<typeof rng>;

/* ---------- wobbly geometry ---------- */
const f = (n: number) => n.toFixed(1);
type P = [number, number];

/** Smooth closed path through points (Catmull-Rom -> cubic Bezier). */
function closedPath(pts: P[]): string {
  const n = pts.length;
  let d = `M${f(pts[0][0])},${f(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    const c1: P = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: P = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${f(c1[0])},${f(c1[1])} ${f(c2[0])},${f(c2[1])} ${f(p2[0])},${f(p2[1])}`;
  }
  return d + 'Z';
}

function blob(r: R, cx: number, cy: number, rx: number, ry: number, wobble: number, n = 12): string {
  const start = r.range(0, Math.PI * 2);
  const pts: P[] = [];
  for (let i = 0; i < n; i++) {
    const a = start + (i / n) * Math.PI * 2;
    const k = 1 + r.range(-wobble, wobble);
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  return closedPath(pts);
}

/** A slightly bent stroke between two points, like a pen line. */
function stroke(r: R, a: P, b: P, bend = 4): string {
  const mx = (a[0] + b[0]) / 2 + r.range(-bend, bend);
  const my = (a[1] + b[1]) / 2 + r.range(-bend, bend);
  return `M${f(a[0])},${f(a[1])} Q${f(mx)},${f(my)} ${f(b[0])},${f(b[1])}`;
}

const inked = (d: string, fill: string, w = 5) =>
  `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
const line = (d: string, w = 5, color = INK) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

/* ---------- parts ---------- */
const CX = 128, CY = 142, FR = 62;

function hair(r: R, color: string, accent: string, pinned?: HairStyle): { back: string; front: string } {
  const rolled = r.pick(['spiky', 'curly', 'beanie', 'swoop', 'headphones', 'bun'] as const);
  const style = pinned ?? rolled;
  if (style === 'spiky') {
    const pts: P[] = [];
    const spikes = 7;
    for (let i = 0; i <= spikes * 2; i++) {
      const a = Math.PI * (1.05 + (i / (spikes * 2)) * 0.9);
      const rad = i % 2 ? FR + r.range(22, 34) : FR - 6;
      pts.push([CX + Math.cos(a) * rad, CY - 8 + Math.sin(a) * rad]);
    }
    const d = `M${pts.map((p) => `${f(p[0])},${f(p[1])}`).join(' L')} Q${CX},${CY - 30} ${f(pts[0][0])},${f(pts[0][1])}Z`;
    return { back: '', front: inked(d, color) };
  }
  if (style === 'curly') {
    let s = '';
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (1.0 + (i / 8) * 1.0);
      s += inked(blob(r, CX + Math.cos(a) * (FR - 2), CY - 6 + Math.sin(a) * (FR - 2), 17, 16, 0.12, 8), color, 4);
    }
    return { back: s, front: '' };
  }
  if (style === 'beanie') {
    const cap = `M${CX - FR - 4},${CY - 26} C${CX - FR},${CY - FR - 54} ${CX + FR},${CY - FR - 54} ${CX + FR + 4},${CY - 26} Z`;
    const band = blob(r, CX, CY - 28, FR + 6, 10, 0.04, 14);
    const pom = blob(r, CX + r.range(-6, 6), CY - FR - 42, 14, 13, 0.15, 9);
    let stripes = '';
    for (let i = -2; i <= 2; i++) stripes += line(stroke(r, [CX + i * 18, CY - 36], [CX + i * 15, CY - FR - 26], 3), 3);
    return { back: '', front: inked(cap, accent) + stripes + inked(band, color) + inked(pom, '#ffffff') };
  }
  if (style === 'swoop') {
    const d = `M${CX - FR - 4},${CY + 4} C${CX - FR - 14},${CY - FR - 30} ${CX + 30},${CY - FR - 40} ${CX + FR + 6},${CY - 22}
      C${CX + 30},${CY - 40} ${CX - 10},${CY - 34} ${CX - FR + 14},${CY - 6} Z`;
    return { back: '', front: inked(d, color) };
  }
  if (style === 'headphones') {
    const tuft = inked(blob(r, CX, CY - FR + 6, FR - 4, 26, 0.12, 12), color);
    const band = line(`M${CX - FR - 6},${CY - 4} C${CX - FR - 6},${CY - FR - 56} ${CX + FR + 6},${CY - FR - 56} ${CX + FR + 6},${CY - 4}`, 9);
    const cupL = inked(blob(r, CX - FR - 6, CY + 2, 13, 22, 0.06, 10), accent);
    const cupR = inked(blob(r, CX + FR + 6, CY + 2, 13, 22, 0.06, 10), accent);
    return { back: tuft, front: band + cupL + cupR };
  }
  // bun
  const top = inked(blob(r, CX, CY - FR + 4, FR - 2, 30, 0.08, 12), color);
  const bun = inked(blob(r, CX + r.range(-10, 10), CY - FR - 34, 24, 22, 0.1, 10), color);
  const tie = line(stroke(r, [CX - 14, CY - FR - 14], [CX + 14, CY - FR - 14], 2), 5, accent);
  return { back: bun + top, front: tie };
}

function eyes(r: R): string {
  const y = CY - 4, dx = 22;
  const style = r.pick(['dots', 'happy', 'glasses', 'wink', 'sleepy'] as const);
  const dot = (x: number) => `<ellipse cx="${f(x + r.range(-1, 1))}" cy="${f(y)}" rx="5.5" ry="7" fill="${INK}"/>`;
  const shine = (x: number) => `<circle cx="${f(x + 2)}" cy="${f(y - 3)}" r="1.8" fill="#fff"/>`;
  if (style === 'dots') return dot(CX - dx) + dot(CX + dx) + shine(CX - dx) + shine(CX + dx);
  if (style === 'happy')
    return line(`M${CX - dx - 9},${y + 3} Q${CX - dx},${y - 9} ${CX - dx + 9},${y + 3}`) +
      line(`M${CX + dx - 9},${y + 3} Q${CX + dx},${y - 9} ${CX + dx + 9},${y + 3}`);
  if (style === 'wink')
    return dot(CX - dx) + shine(CX - dx) + line(`M${CX + dx - 9},${y} Q${CX + dx},${y + 6} ${CX + dx + 9},${y}`);
  if (style === 'sleepy')
    return line(`M${CX - dx - 9},${y} Q${CX - dx},${y + 7} ${CX - dx + 9},${y}`) +
      line(`M${CX + dx - 9},${y} Q${CX + dx},${y + 7} ${CX + dx + 9},${y}`);
  // glasses
  return dot(CX - dx) + dot(CX + dx) +
    inked(blob(r, CX - dx, y, 16, 15, 0.05, 10), 'rgba(255,255,255,0.35)', 4) +
    inked(blob(r, CX + dx, y, 16, 15, 0.05, 10), 'rgba(255,255,255,0.35)', 4) +
    line(stroke(r, [CX - 7, y - 2], [CX + 7, y - 2], 2), 4);
}

function mouth(r: R): string {
  const y = CY + 26;
  const style = r.pick(['smile', 'grin', 'o', 'smirk', 'tongue'] as const);
  if (style === 'smile') return line(`M${CX - 16},${y - 4} Q${CX},${y + 12} ${CX + 16},${y - 4}`);
  if (style === 'smirk') return line(`M${CX - 12},${y + 2} Q${CX + 4},${y + 8} ${CX + 16},${y - 6}`);
  if (style === 'o') return inked(blob(r, CX, y + 2, 7, 8, 0.08, 8), '#7f1d1d', 4);
  const open = `M${CX - 18},${y - 4} Q${CX},${y + 22} ${CX + 18},${y - 4} Z`;
  if (style === 'tongue')
    return inked(open, '#7f1d1d', 4) + inked(blob(r, CX + 4, y + 8, 7, 5, 0.1, 8), '#f472b6', 3);
  return inked(open, '#ffffff', 4) + line(`M${CX - 16},${y + 1} L${CX + 16},${y + 1}`, 2.5);
}

function extras(r: R, accent: string): string {
  let s = '';
  // blush
  s += `<ellipse cx="${CX - 38}" cy="${CY + 14}" rx="9" ry="5" fill="#fb7185" opacity="0.45"/>`;
  s += `<ellipse cx="${CX + 38}" cy="${CY + 14}" rx="9" ry="5" fill="#fb7185" opacity="0.45"/>`;
  if (r.chance(0.4)) for (let i = 0; i < 5; i++)
    s += `<circle cx="${f(CX + r.range(-14, 14) + (i % 2 ? 30 : -30))}" cy="${f(CY + r.range(6, 16))}" r="1.6" fill="${INK}" opacity="0.6"/>`;
  // floating doodles in the corners: sparkles, a heart or a squiggle
  const corners: P[] = [[40, 46], [216, 50], [34, 214], [222, 210]];
  for (const [x, y] of corners) {
    if (!r.chance(0.55)) continue;
    const kind = r.pick(['spark', 'heart', 'squiggle', 'dot'] as const);
    if (kind === 'spark')
      s += line(`M${x},${y - 11} L${x},${y + 11} M${x - 11},${y} L${x + 11},${y} M${x - 7},${y - 7} L${x + 7},${y + 7} M${x + 7},${y - 7} L${x - 7},${y + 7}`, 3.5, accent);
    else if (kind === 'heart')
      s += inked(`M${x},${y + 10} C${x - 16},${y - 2} ${x - 8},${y - 14} ${x},${y - 4} C${x + 8},${y - 14} ${x + 16},${y - 2} ${x},${y + 10} Z`, accent, 3);
    else if (kind === 'squiggle')
      s += line(`M${x - 14},${y} q4,-8 8,0 t8,0 t8,0`, 3.5, accent);
    else s += `<circle cx="${x}" cy="${y}" r="5" fill="${accent}" stroke="${INK}" stroke-width="3"/>`;
  }
  return s;
}

function avatar(seed: string, pinned?: HairStyle): string {
  const r = rng(seed);
  const bg = r.pick(BACKGROUNDS), skin = r.pick(SKINS), hairColor = r.pick(HAIRS), accent = r.pick(ACCENTS);
  const h = hair(r, hairColor, accent, pinned);
  const neck = inked(`M${CX - 18},${CY + 52} L${CX - 20},${CY + 78} L${CX + 20},${CY + 78} L${CX + 18},${CY + 52} Z`, skin);
  const shirt = inked(`M${CX - 70},258 C${CX - 66},${CY + 72} ${CX + 66},${CY + 72} ${CX + 70},258 Z`, accent);
  const ears = inked(blob(r, CX - FR + 2, CY + 4, 11, 14, 0.1, 8), skin, 4) + inked(blob(r, CX + FR - 2, CY + 4, 11, 14, 0.1, 8), skin, 4);
  const face = inked(blob(r, CX, CY, FR, FR + 4, 0.045, 14), skin);
  // a second, offset pass of the outline sells the hand-drawn look
  const sketch = line(blob(r, CX + 1.5, CY - 1, FR + 1, FR + 4, 0.05, 14), 1.6);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256" role="img" aria-label="Doodle avatar">
  <rect width="256" height="256" fill="#fffaf3"/>
  ${inked(blob(r, 128, 132, 112, 108, 0.07, 14), bg, 4)}
  ${extras(r, accent)}
  ${shirt}${neck}${h.back}${ears}${face}${sketch}${eyes(r)}${mouth(r)}${h.front}
</svg>
`;
}

mkdirSync(OUT, { recursive: true });
for (const { id, seed, hair } of AVATARS) {
  writeFileSync(resolve(OUT, `${id}.svg`), avatar(seed, hair), 'utf8');
  console.log(`[avatars] public/avatars/${id}.svg`);
}
