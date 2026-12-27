import { HAZARDS, curvatureAt, halfWidthAt, hazardD } from '../shared/track';
import type { Input, TruckState } from '../shared/types';

/** A careful driver: picks the clearest lane ahead and slows for bumps, boulders and bends. */
export function bot(t: TruckState, clock: number): Input {
  const edge = halfWidthAt(t.s) - 1.3;
  const ahead = HAZARDS.filter((h) => h.s - t.s > -3 && h.s - t.s < 30 && (h.level ?? 0) <= t.diff && !t.hit.includes(h.id));
  let throttle = 0.55, brake = false;
  if (Math.abs(curvatureAt(t.s + 8)) > 0.02) throttle = 0.35;
  if (ahead.some((h) => h.type === 'bump' || h.type === 'pothole')) throttle = 0.15;
  const lanes = Array.from({ length: 17 }, (_, i) => -edge + (i * edge) / 8);
  const cost = (d: number) =>
    ahead.filter((h) => h.type !== 'bump' && h.type !== 'boulder' && Math.abs(h.d - d) < h.w + 1.5).length * 10 + Math.abs(d - t.d) * 0.1;
  const target = lanes.reduce((a, b) => (cost(b) < cost(a) ? b : a));
  for (const h of ahead) {
    if (h.type !== 'boulder') continue;
    const gap = h.s - t.s;
    const eta = Math.max(0, gap) / 8;
    const clash = [eta - 0.4, eta, eta + 0.4].some((e) => Math.abs(hazardD(h, clock + e) - t.d) < h.w + 1.6);
    if (clash && gap > 5 && gap < 16) brake = true;
    else if (gap < 16) throttle = 0.6;
  }
  const steer = Math.max(-1, Math.min(1, (target - t.d) * 0.6 + curvatureAt(t.s) * t.v * t.v * 0.05));
  return { steer, throttle, brake, mic: throttle };
}
