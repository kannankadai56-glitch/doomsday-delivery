/** Road geometry and hazard layout. Pure data: used by the server and the renderer alike. */
export const TRACK_LENGTH = 14400;
export const ZONE_STARTS = [0, 4800, 9600] as const;
export const ZONE_NAMES = ['Desert Highway', 'Foothills Climb', 'Steep Mountain Slope'] as const;
export const CHECKPOINTS = [0, 2400, 4800, 7200, 9600, 12000];

export type HazardType = 'cone' | 'barricade' | 'wreck' | 'bump' | 'pothole' | 'slab' | 'slick' | 'debris' | 'boulder' | 'donut' | 'chicken';
export interface Hazard {
  id: number; type: HazardType; s: number; d: number;
  w: number; len: number;                       // half width, length
  level?: number;                               // lowest difficulty that has it
  amp?: number; freq?: number; phase?: number;  // boulders only
}

export const zoneAt = (s: number) => (s >= ZONE_STARTS[2] ? 2 : s >= ZONE_STARTS[1] ? 1 : 0);
export const halfWidthAt = (s: number) => [7, 5.5, 5][zoneAt(s)];

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Rise per metre of road. */
export function slopeAt(s: number): number {
  return 0.09 * smooth(4790, 4860, s) + 0.13 * smooth(9590, 9660, s) - 0.22 * smooth(TRACK_LENGTH - 55, TRACK_LENGTH - 20, s);
}

/** Compass heading in radians. Kept within about +/-75 degrees so the road never crosses itself. */
export function headingAt(s: number): number {
  const highway = 0.18 * Math.sin(s / 55);
  const foothill = 0.85 * Math.sin((s - 4800) / 34);
  const mountain = 1.25 * Math.tanh(2.2 * Math.sin((s - 9600) / 42));
  const a = smooth(4780, 4840, s), b = smooth(9580, 9640, s), end = 1 - smooth(TRACK_LENGTH - 80, TRACK_LENGTH - 30, s);
  return (highway * (1 - a) + foothill * a * (1 - b) + mountain * b) * end * smooth(10, 80, s);
}

export const curvatureAt = (s: number) => (headingAt(s + 1) - headingAt(s - 1)) / 2;

const STEP = 2, PAD = 160;
const samples: { x: number; y: number; z: number }[] = [];
{
  let x = 0, y = 0, z = PAD;
  for (let s = -PAD; s <= TRACK_LENGTH + PAD; s += STEP) {
    samples.push({ x, y, z });
    const h = headingAt(s + STEP / 2);
    x += Math.sin(h) * STEP;
    z -= Math.cos(h) * STEP;
    y += slopeAt(s + STEP / 2) * STEP;
  }
}

/** World position of a road coordinate (s, d). */
export function worldAt(s: number, d = 0) {
  const f = Math.min(samples.length - 1.001, Math.max(0, (s + PAD) / STEP));
  const i = Math.floor(f), t = f - i, a = samples[i], b = samples[i + 1];
  const heading = headingAt(s);
  return {
    x: a.x + (b.x - a.x) * t + Math.cos(heading) * d,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t + Math.sin(heading) * d,
    heading,
  };
}

function rng(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
}

function buildHazards(): Hazard[] {
  const r = rng(1945), out: Hazard[] = [];
  const add = (h: Omit<Hazard, 'id'>) => out.push({ id: out.length, ...h });
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const side = () => (r() < 0.5 ? -1 : 1);
  const size: Record<HazardType, [number, number]> = {
    cone: [0.5, 1], barricade: [1.6, 1], wreck: [1.4, 4], bump: [7, 1.4], pothole: [1.3, 2.4],
    slab: [1.5, 2], slick: [2.6, 9], debris: [0.8, 1.5], boulder: [1.4, 2.8], donut: [0.7, 1.5], chicken: [0.4, 1],
  };
  const put = (type: HazardType, s: number, d: number, extra: Partial<Hazard> = {}) =>
    add({ type, s, d, w: size[type][0], len: size[type][1], ...extra });

  for (let s = 70; s < 4780; s += 38 + r() * 16) {
    const type = pick<HazardType>(['cone', 'cone', 'barricade', 'wreck', 'bump']);
    const d = side() * (2 + r() * 3);
    if (type === 'bump') put(type, s, 0);
    else if (type === 'cone') for (let k = 0; k < 3; k++) put(type, s + k * 4, d - k * 0.6 * Math.sign(d));
    else put(type, s, d);
  }
  let chicane = 1;
  for (let s = 4830; s < 9580; s += 34 + r() * 14) {
    const type = pick<HazardType>(['pothole', 'pothole', 'slab', 'slab', 'bump']);
    chicane = -chicane;
    if (type === 'bump') put(type, s, 0, { w: 5.5 });
    else put(type, s, chicane * (1.8 + r() * 2));
  }
  for (let s = 9650; s < TRACK_LENGTH - 70; s += 36 + r() * 14) {
    const type = pick<HazardType>(['boulder', 'boulder', 'debris', 'slick']);
    if (type === 'boulder') put(type, s, 0, { amp: 3.8, freq: 0.9 + r() * 0.7, phase: r() * 6.28 });
    else put(type, s, side() * (1 + r() * 2.5));
  }
  for (let s = 140; s < TRACK_LENGTH - 100; s += 170) put('donut', s, side() * r() * 3);
  for (let s = 105; s < TRACK_LENGTH - 100; s += 130) put('chicken', s, side() * r() * 4);
  for (const h of out) if (h.id % 2 && h.type !== 'donut') h.level = 1;
  for (let s = 250; s < TRACK_LENGTH - 80; s += 55) {
    const type = pick<HazardType>(['debris', 'slick', 'boulder']);
    put(type, s, type === 'boulder' ? 0 : side() * r() * 3, { level: 2, amp: 3.8, freq: 1 + r(), phase: r() * 6 });
  }
  return out;
}

export const HAZARDS = buildHazards();

/** Lateral position at race time t (only boulders move). */
export const hazardD = (h: Hazard, t: number) =>
  h.type === 'boulder' ? h.amp! * Math.sin(t * h.freq! + h.phase!) : h.d;
