/** Deterministic truck, bomb and chain simulation. The server runs it authoritatively; the client predicts with it. */
import { HAZARDS, TRACK_LENGTH, curvatureAt, halfWidthAt, hazardD, slopeAt, type Hazard } from './track';
import { biomeAt } from './biomes';
import { stepTraffic } from './ChennaiTraffic';
import { scanPhase } from './challenges';
import { DIFFICULTY } from './DifficultyConfig';
import type { Input, TruckState } from './types';

export const MAX_SPEED = 22;
export const CHAIN_REST = 12;
export const CHAIN_MAX = 19;
export const FINISH_S = TRACK_LENGTH - 25;
const BOOM_SECONDS = 3.5;
const TRUCK_HALF_W = 1.2, TRUCK_HALF_L = 2.6;

export function createTruck(slot = 0, count = 1, convoy = false, diff = 1): TruckState {
  const t: TruckState = {
    diff, clamp: 0, cool: 0, chal: 0, prankCool: 0, seed: 1, near: 0,
    s: 0, d: 0, v: 0, lv: 0, roll: 0, rollV: 0, pitch: 0, pitchV: 0, integrity: 100, checkpoint: 0,
    boom: 0, invuln: 0, slick: 0, braking: false, finished: false, time: 0, explosions: 0, lastHit: 0, hit: [],
  };
  place(t, 0, slot, count, convoy);
  return t;
}

/** Convoys line up nose to tail; racers line up side by side. */
function place(t: TruckState, s: number, slot: number, count: number, convoy: boolean) {
  t.s = s + (convoy ? (count - 1 - slot) * 10 : 0);
  t.d = convoy ? (slot % 2 ? 1.8 : -1.8) : (slot - (count - 1) / 2) * 2.8;
  t.v = t.lv = t.roll = t.rollV = t.pitch = t.pitchV = 0;
  t.slick = 0;
  t.invuln = 1.5;
  t.hit = HAZARDS.filter((h) => h.s < t.s - 8).map((h) => h.id);
}

export function damage(t: TruckState, amount: number) {
  if (t.boom > 0 || t.finished || amount <= 0) return;
  t.integrity = Math.max(0, t.integrity - amount * DIFFICULTY[t.diff].fragility);
  if (t.integrity === 0) {
    t.boom = BOOM_SECONDS;
    t.explosions++;
    t.v = t.lv = 0;
  }
}

function jolt(t: TruckState, amount: number) {
  if (t.invuln > 0) return;
  t.lastHit++;
  t.invuln = 0.35;
  damage(t, amount);
}

function strike(t: TruckState, h: Hazard, d: number) {
  t.hit.push(h.id);
  const v = Math.abs(t.v), away = Math.sign(t.d - d) || 1;
  const solid = (base: number, perV: number, keep: number) => {
    jolt(t, base + v * perV);
    t.v *= keep;
    t.lv += away * 3;
    t.rollV += away * 2.5;
    t.pitchV += v * 0.18;
  };
  switch (h.type) {
    case 'cone': solid(0.5, 0.15, 0.95); break;
    case 'debris': solid(2, 0.4, 0.8); break;
    case 'barricade': solid(3, 0.7, 0.55); break;
    case 'slab': solid(3, 0.7, 0.5); break;
    case 'wreck': solid(4, 0.9, 0.35); break;
    case 'boulder': solid(12, 0.6, 0.25); break;
    // Bumps and potholes are harmless at a crawl.
    case 'bump': if (v > 6) { jolt(t, (v - 6) * 0.9); t.pitchV += v * 0.25 * biomeAt(t.s).bounce; } break;
    case 'pothole': if (v > 5) { jolt(t, (v - 5) * 1.0); t.rollV += away * v * 0.2; t.v *= 0.8; } break;
    case 'donut': t.integrity = Math.min(100, t.integrity + 15); break;
    case 'chicken': break; // the chicken is fine
    case 'slick': t.slick = 1.4; t.lv += (t.lv >= 0 ? 1 : -1) * v * 0.12; break;
  }
}

/** Advance one truck. `clock` is race time and positions the boulders. */
export function stepTruck(t: TruckState, input: Input, dt: number, clock: number, slot = 0, count = 1, convoy = false) {
  if (t.finished) { t.v = t.lv = 0; return; }
  if (t.boom > 0) {
    t.time += dt;
    t.boom -= dt;
    if (t.boom <= 0) {
      t.boom = 0;
      t.integrity = 100;
      place(t, DIFFICULTY[t.diff].checkpoints[t.checkpoint - 1] ?? 0, slot, count, convoy);
    }
    return;
  }
  t.time += dt;
  t.invuln = Math.max(0, t.invuln - dt);
  t.slick = Math.max(0, t.slick - dt);
  t.braking = input.brake;
  const D = DIFFICULTY[t.diff];
  t.clamp = Math.max(0, t.clamp - dt);
  t.cool = Math.max(0, t.cool - dt);
  if (input.clamp && t.cool === 0) { t.clamp = 1.5; t.cool = 8; }

  if (t.chal === 1 && scanPhase(clock) === 'on' && Math.abs(t.v) > 1) damage(t, 6 * dt);
  if (t.chal === 2) damage(t, (0.2 * dt) / D.fragility); // same decay on every difficulty
  if (t.chal !== 2 && t.invuln === 0) t.integrity = Math.min(100, t.integrity + D.repair * dt);
  const v0 = t.v, slope = slopeAt(t.s);
  if (input.brake) {
    // Brake wins over everything and holds on the steepest grade.
    t.v = Math.sign(t.v) * Math.max(0, Math.abs(t.v) - 11 * dt);
    if (v0 > 13) damage(t, (v0 - 13) * 0.55 * dt);
  } else if (input.throttle > 0.03) {
    const target = 2 + input.throttle * (MAX_SPEED - 2);
    t.v += Math.max(-3.5 * dt, Math.min((3 + 7 * input.throttle) * dt, target - t.v));
  } else {
    // Silence: coast on the flat, roll back on a grade.
    t.v -= 9.8 * slope * D.rollback * dt;
    const drag = 0.9 * dt;
    t.v = Math.abs(t.v) <= drag && slope < 0.05 ? 0 : t.v - Math.sign(t.v) * drag;
    t.v = Math.max(-7, t.v);
  }
  const accel = (t.v - v0) / dt;

  // Steering, with curves pushing the truck outward.
  const curve = curvatureAt(t.s);
  const grip = Math.min(1, Math.abs(t.v) / 7);
  const wantLv = input.steer * 6 * grip * Math.sign(t.v || 1) - curve * t.v * t.v * 0.24;
  const lv0 = t.lv;
  t.lv += (wantLv - t.lv) * Math.min(1, (t.slick > 0 ? 0.8 : 7 * biomeAt(t.s).grip) * dt);
  const latAccel = (t.lv - lv0) / dt + curve * t.v * t.v * 0.5;

  t.s = Math.max(0, t.s + t.v * dt);
  if (t.s === 0 && t.v < 0) t.v = 0;
  t.d += t.lv * dt;

  const edge = halfWidthAt(t.s) - TRUCK_HALF_W;
  if (Math.abs(t.d) > edge) {
    const impact = Math.abs(t.lv);
    t.d = Math.sign(t.d) * edge;
    if (impact > 1.5) { jolt(t, impact * 1.3); t.v *= 0.85; t.rollV -= Math.sign(t.d) * impact * 0.5; }
    t.lv = 0;
    damage(t, Math.max(0, Math.abs(t.v) - 8) * 0.25 * dt); // grinding the rail
  }

  stepTraffic(t, dt, clock, damage);

  for (const h of HAZARDS) {
    if ((h.level ?? 0) > t.diff || Math.abs(h.s - t.s) > h.len / 2 + TRUCK_HALF_L || t.hit.includes(h.id)) continue;
    const d = hazardD(h, clock * D.boulder);
    if (Math.abs(d - t.d) < h.w + TRUCK_HALF_W) strike(t, h, d);
  }

  // Bomb sway: damped springs. Braking clamps the chains down.
  const damping = t.clamp > 0 ? 14 : input.brake ? 7 : 1.6;
  t.rollV += (-22 * t.roll - damping * t.rollV - latAccel * 0.32) * dt;
  t.pitchV += (-26 * t.pitch - damping * t.pitchV - (input.brake ? accel * 0.08 : accel * 0.35)) * dt;
  t.roll += t.rollV * dt;
  t.pitch += t.pitchV * dt;
  if (!t.clamp) damage(t, Math.max(0, Math.abs(t.roll) - 0.22) * 9 * dt);
  if (!t.clamp) damage(t, Math.max(0, Math.abs(t.pitch) - 0.22) * 6 * dt);
  damage(t, Math.max(0, t.v - 17) * 0.3 * dt); // shouting rattles the casing

  D.checkpoints.forEach((c, i) => { if (t.s >= c && t.checkpoint <= i) { t.checkpoint = i + 1; t.integrity = 100; } });
  if (t.s >= FINISH_S) { t.finished = true; t.v = t.lv = 0; }
}

/** Elastic tether between consecutive convoy trucks. Call after all trucks have stepped. */
export function stepChain(trucks: TruckState[], dt: number) {
  for (let i = 0; i + 1 < trucks.length; i++) {
    const a = trucks[i], b = trucks[i + 1];
    if (a.finished || b.finished || a.boom > 0 || b.boom > 0) continue;
    const ds = b.s - a.s, dd = b.d - a.d;
    const dist = Math.hypot(ds, dd) || 0.001;
    const stretch = dist - CHAIN_REST;
    if (stretch <= 0) continue;
    const ns = ds / dist, nd = dd / dist;
    const separating = (b.v - a.v) * ns + (b.lv - a.lv) * nd;
    const pull = (stretch * 2.2 + Math.max(0, separating) * 1.2) * dt;
    const tug = (t: TruckState, sign: number) => {
      if (t.braking) return; // a braked truck is an anchor
      t.v += sign * pull * ns;
      t.lv += sign * pull * nd;
      t.pitchV += sign * pull * ns * 0.5;
      t.rollV += sign * pull * nd * 0.5;
    };
    tug(a, 1);
    tug(b, -1);
    const yank = DIFFICULTY[a.diff].rollback * Math.max(0, separating - 4) * 1.2 + Math.max(0, stretch - 4) * 0.5;
    damage(a, yank * dt);
    damage(b, yank * dt);

    if (dist > CHAIN_MAX) {
      // Fully taut: the chain does not stretch further.
      const over = dist - CHAIN_MAX;
      const wa = a.braking === b.braking ? 0.5 : a.braking ? 0 : 1;
      a.s += ns * over * wa; a.d += nd * over * wa;
      b.s -= ns * over * (1 - wa); b.d -= nd * over * (1 - wa);
      if (separating > 0) {
        a.v += ns * separating * wa;
        b.v -= ns * separating * (1 - wa);
      }
    }
  }
}

/** Shared tick for a whole race. In co-op one explosion sends the convoy back together. */
export function stepRace(trucks: TruckState[], inputs: Input[], dt: number, clock: number, convoy: boolean) {
  const before = trucks.map((t) => t.boom > 0);
  trucks.forEach((t, i) => stepTruck(t, inputs[i], dt, clock, i, trucks.length, convoy));
  if (!convoy) {
    // Versus: a honk rattles every rival within 40 m.
    trucks.forEach((t, i) => {
      t.prankCool = Math.max(0, t.prankCool - dt);
      if (!inputs[i].prank || t.prankCool > 0 || t.finished || t.boom > 0) return;
      t.prankCool = 10;
      for (const o of trucks)
        if (o !== t && !o.finished && o.boom === 0 && !o.clamp && Math.abs(o.s - t.s) < 40) { o.lastHit++; damage(o, 5); }
    });
    return;
  }
  stepChain(trucks, dt);
  const blown = trucks.find((t, i) => t.boom > 0 && !before[i]);
  if (blown)
    for (const t of trucks)
      if (!t.finished && t.boom === 0) { t.boom = blown.boom; t.checkpoint = blown.checkpoint; t.v = t.lv = 0; }
}

/** Lower is better: time plus half a second per missing percent of bomb. */
export const raceScore = (t: TruckState) => t.time + (100 - t.integrity) * 0.5;
