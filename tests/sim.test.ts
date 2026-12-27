import assert from 'node:assert/strict';
import { CHAIN_MAX, createTruck, stepRace, stepTruck } from '../shared/TruckPhysics';
import { NO_INPUT, type Input, type TruckState } from '../shared/types';
import { bot } from './bot';

const dt = 1 / 60;
const run = (t: TruckState, input: Input, secs: number) => { for (let i = 0; i < secs * 60; i++) stepTruck(t, input, dt, i * dt); };
const at = (s: number) => { const t = createTruck(); t.s = s; t.invuln = 99; return t; };

{ const t = at(10000); run(t, NO_INPUT, 2); assert(t.s < 10000, 'silence rolls back on the mountain'); }
{ const t = at(10000); run(t, { ...NO_INPUT, brake: true }, 3); assert.equal(t.s, 10000, 'STOP holds on the slope'); }
{ const t = at(10000); run(t, { ...NO_INPUT, throttle: 0.2 }, 3); assert(t.s > 10005, 'a hum still climbs'); }
{ const t = at(100); t.integrity = 1; t.invuln = 0; t.d = 5.79; t.lv = 8; t.v = 20;
  stepTruck(t, NO_INPUT, dt, 0); assert(t.boom > 0, 'explodes at 0%');
  run(t, NO_INPUT, 4); assert.equal(t.integrity, 100, 'checkpoint reset restores the bomb'); }

function drive(count: number, convoy: boolean, pilot: (t: TruckState, clock: number) => Input) {
  const trucks = Array.from({ length: count }, (_, i) => createTruck(i, count, convoy));
  let clock = 0, maxGap = 0;
  while (clock < 3600 && !trucks.every((t) => t.finished)) {
    clock += dt;
    stepRace(trucks, trucks.map((t) => pilot(t, clock)), dt, clock, convoy);
    if (convoy) for (let i = 1; i < count; i++)
      if (!trucks[i].finished && !trucks[i - 1].finished && trucks[i].boom === 0 && trucks[i - 1].boom === 0)
        maxGap = Math.max(maxGap, Math.abs(trucks[i].s - trucks[i - 1].s));
  }
  return { trucks, clock, maxGap };
}

for (const [label, count, convoy] of [['solo', 1, false], ['versus x4', 4, false], ['co-op x2', 2, true], ['co-op x4', 4, true]] as const) {
  const r = drive(count, convoy, bot);
  console.log(label.padEnd(10), 'time', r.clock.toFixed(0) + 's', 'integrity', r.trucks.map((t) => t.integrity.toFixed(0)).join('/'),
    'booms', r.trucks.map((t) => t.explosions).join('/'), 'maxGap', r.maxGap.toFixed(1));
  assert(r.trucks.every((t) => t.finished), `${label}: track must be completable`);
  assert(r.maxGap <= CHAIN_MAX + 1, `${label}: chain holds`);
}
const reckless = drive(1, false, () => ({ steer: 0, throttle: 1, brake: false, mic: 1 }));
console.log('reckless   booms', reckless.trucks[0].explosions, 'finished', reckless.trucks[0].finished);
assert(reckless.trucks[0].explosions > 0, 'shouting the whole way must be punished');
console.log('sim tests passed');

import { BrakeLatch } from '../client/src/game/BrakeLatch';
{
  const b = new BrakeLatch();
  b.engage(10);
  for (let t = 10; t < 13; t += 0.05) b.update(0.6, t);
  assert(b.engaged, 'continuous noise never releases the brake');
  b.update(0, 13);
  for (let t = 13.1; t < 13.4; t += 0.05) b.update(0.3, t);
  assert(b.engaged, 'a short blip is ignored');
  for (let t = 13.4; t < 14; t += 0.05) b.update(0.3, t);
  assert(!b.engaged, 'quiet then a steady hum releases');
  console.log('brake latch tests passed');
}
