/** Traffic is a pure function of (seed, difficulty, race clock): the same on server and phones. */
import { TRACK_LENGTH, halfWidthAt, zoneAt } from './track';
import { TRAFFIC, VEHICLES, ZONE_DENSITY } from './TrafficConfig';
import type { TruckState } from './types';

export interface Vehicle { id: number; type: number; s: number; d: number; v: number; blink: number }

const hash = (a: number, b: number, c = 0) => {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 1, 0xc2b2ae35) ^ Math.imul(c + 7, 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const typeFor = (r: number) => {
  let left = r * VEHICLES.reduce((n, v) => n + v.share, 0);
  return VEHICLES.findIndex((v) => (left -= v.share) < 0);
};

export function trafficAt(seed: number, diff: number, clock: number, from: number, to: number): Vehicle[] {
  const T = TRAFFIC[diff], count = Math.round((TRACK_LENGTH / 1000) * T.perKm), t = Math.max(0, clock), out: Vehicle[] = [];
  for (let id = 0; id < count; id++) {
    const type = typeFor(hash(seed, id, 1)), spec = VEHICLES[type];
    const speed = spec.v * (0.85 + 0.3 * hash(seed, id, 2));
    // Sudden stops: stand still for the last 3 s of every period.
    let moving = t, v = speed;
    if (T.stopEvery) {
      const P = T.stopEvery, p = t + hash(seed, id, 3) * P, off = hash(seed, id, 3) * P;
      const run = (x: number) => Math.floor(x / P) * (P - 3) + Math.min(x % P, P - 3);
      moving = run(p) - run(off);
      if (p % P > P - 3) v = 0;
    }
    const s = (((id + 0.8 * hash(seed, id, 4)) * TRACK_LENGTH) / count + speed * moving) % TRACK_LENGTH;
    if (s < from - 10 || s > to + 40 || (s < 90 && t < 10)) continue;
    const zone = zoneAt(s);
    if ((zone === 2 && !spec.hill) || hash(seed, id, 5) > ZONE_DENSITY[zone]) continue;

    // Lanes are -1, 0, 1. Buses and lorries keep left or centre.
    const lane = (k: number) => {
      const r = hash(seed, id, 100 + k);
      return spec.mass >= 2 ? (r < 0.6 ? -1 : 0) : Math.floor(r * 3) - 1;
    };
    const P = T.lanePeriod * (spec.kind === 'auto' ? 0.6 : 1), at = t / P + hash(seed, id, 6), k = Math.floor(at);
    const x = Math.min(1, (at - k) * P / (spec.kind === 'auto' ? 0.7 : 1.8));
    const a = lane(k - 1), pos = a + (lane(k) - a) * x * x * (3 - 2 * x);
    const next = (1 - (at - k)) * P < 0.9 ? Math.sign(lane(k + 1) - lane(k)) : 0;
    const d = pos * halfWidthAt(s) * 0.6 + T.drift * Math.sin(t * 1.3 + id);
    out.push({ id, type, s, d, v, blink: next });
  }
  // Light vehicles swing around a slower bus or lorry ahead.
  const heavy = out.filter((o) => VEHICLES[o.type].mass >= 2);
  for (const c of out) {
    if (VEHICLES[c.type].mass >= 2) continue;
    for (const b of heavy) {
      const gap = b.s - c.s;
      if (gap < -8 || gap > 25 || Math.abs(b.d - c.d) > 2.6) continue;
      const weight = Math.min(1, (25 - gap) / 12, (gap + 8) / 6);
      const side = b.d > 0 ? -1 : 1;
      c.d += (b.d + side * 3 - c.d) * weight;
    }
    const edge = halfWidthAt(c.s) + (VEHICLES[c.type].kind === 'bike' ? 0.8 : -1);
    c.d = Math.max(-edge, Math.min(edge, c.d));
  }
  return out.filter((o) => o.s >= from && o.s <= to);
}

/** Collisions and close calls for one truck. */
export function stepTraffic(t: TruckState, dt: number, clock: number, hurt: (t: TruckState, amount: number) => void) {
  for (const c of trafficAt(t.seed, t.diff, clock, t.s - 12, t.s + 12)) {
    const spec = VEHICLES[c.type], ds = c.s - t.s, dd = c.d - t.d;
    const gap = Math.abs(dd) - spec.w - 1.2, side = Math.sign(dd) || 1;
    if (Math.abs(ds) < spec.len / 2 + 2.6 && gap < 0) {
      // No damage when they drive into you from behind: they squeeze past.
      if (t.invuln > 0 || (ds < 0 && c.v > t.v)) continue;
      t.lastHit++;
      t.invuln = 1;
      hurt(t, (3 + Math.abs(t.v - c.v) * 0.5) * spec.mass * TRAFFIC[t.diff].damage);
      t.lv = -side * 4;
      t.rollV -= side * 2 * spec.mass;
      t.v = Math.min(t.v, c.v * 0.8);
    } else if (ds <= 0 && ds + (t.v - c.v) * dt > 0 && gap >= 0 && gap < 1.1 && t.v > 10 && t.invuln === 0) {
      t.near++;
      t.rollV += side * 0.8; // wind gust
    }
  }
}
