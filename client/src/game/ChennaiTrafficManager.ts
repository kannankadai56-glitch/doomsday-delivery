/** Draws the shared traffic with pooled meshes, and plays horns and scrape sparks. */
import * as THREE from 'three';
import { trafficAt } from '../../../shared/ChennaiTraffic';
import { VEHICLES } from '../../../shared/TrafficConfig';
import { worldAt } from '../../../shared/track';
import type { TruckState } from '../../../shared/types';
import type { Particles } from './effects';
import { box, mat } from './TrackBuilder';

export class ChennaiTrafficManager {
  readonly group = new THREE.Group();
  ducked: () => boolean = () => false;
  private pool: THREE.Group[][] = VEHICLES.map(() => []);
  private audio?: AudioContext;
  private nextHorn = 0;
  private hits = 0;

  private build(type: number) {
    const { kind, w, len, h, color } = VEHICLES[type], g = new THREE.Group();
    const dark = mat(0x151515), body = mat(color), W = w * 2;
    if (kind === 'bike') g.add(box(0.3, 0.5, len, body, 0, 0.6), box(0.5, 0.7, 0.4, mat(0x2f6fd6), 0, 1.15), box(0.4, 0.4, 0.4, mat(0xd8262c), 0, 1.65));
    else if (kind === 'auto') g.add(box(W, 0.8, len, dark, 0, 0.75), box(W, 0.3, len * 0.8, body, 0, 1.75, 0.2), box(W * 0.7, 0.7, 0.5, body, 0, 1.2, -1));
    else if (kind === 'lorry') g.add(box(W, h - 0.8, len * 0.7, mat(0x8d5a2b), 0, h / 2 + 0.2, len * 0.15), box(W, h - 0.6, len * 0.25, body, 0, h / 2, -len * 0.37));
    else g.add(box(W, h * 0.5, len, body, 0, h * 0.4), box(W * 0.95, h * 0.45, len * (kind === 'bus' ? 0.98 : 0.55), mat(kind === 'bus' ? 0x1e4fa3 : 0x8fb8d0), 0, h * 0.85));
    for (const x of [-w, w]) for (const z of [-len * 0.35, len * 0.35]) if (kind !== 'bike' || x > 0) g.add(box(0.2, 0.6, 0.6, dark, kind === 'bike' ? 0 : x, 0.3, z));
    for (const side of [-1, 1]) {
      const lamp = box(0.22, 0.22, 0.22, mat(0xff9900, { emissive: 0xff9900 }), side * w, 1.1, len / 2);
      lamp.name = `blink${side}`;
      g.add(lamp);
    }
    return g;
  }

  private horn([hz, length, beeps]: number[], loud: number) {
    const a = (this.audio ??= new AudioContext());
    void a.resume();
    const volume = (this.ducked() ? 0.015 : 0.07) * loud;
    for (let i = 0; i < beeps; i++) for (const pitch of [1, 1.26]) { // real horns are two notes
      const o = a.createOscillator(), g = a.createGain(), at = a.currentTime + i * length * 1.6;
      o.type = 'sawtooth';
      o.frequency.value = hz * pitch;
      g.gain.value = volume;
      o.connect(g).connect(a.destination);
      o.start(at);
      o.stop(at + length);
    }
  }

  update(t: TruckState, clock: number, particles: Particles) {
    for (const free of this.pool) for (const m of free) m.visible = false;
    const used = VEHICLES.map(() => 0), crashed = t.lastHit !== this.hits;
    this.hits = t.lastHit;
    for (const c of trafficAt(t.seed, t.diff, clock, t.s - 30, t.s + 180)) {
      const n = used[c.type]++, spec = VEHICLES[c.type];
      let m = this.pool[c.type][n];
      if (!m) { m = this.pool[c.type][n] = this.build(c.type); this.group.add(m); }
      const p = worldAt(c.s, c.d);
      m.visible = true;
      m.position.set(p.x, p.y, p.z);
      m.rotation.y = -p.heading;
      for (const side of [-1, 1]) m.getObjectByName(`blink${side}`)!.visible = c.blink === side && Math.floor(clock * 6) % 2 === 0;
      const ds = c.s - t.s, close = Math.abs(ds) < spec.len / 2 + 6 && Math.abs(c.d - t.d) < spec.w + 2;
      if (close && crashed) {
        this.horn(spec.horn, 2);
        for (let i = 0; i < 12; i++) particles.emit(new THREE.Vector3(p.x, p.y + 1, p.z), 0xffcc33, 0.2, 0.5, Math.cos(i) * 6, 3, Math.sin(i) * 6);
      } else if (close && clock > this.nextHorn && clock > 0) {
        this.horn(spec.horn, 1);
        this.nextHorn = clock + 1.2;
      }
    }
    if (this.nextHorn > clock + 2) this.nextHorn = 0; // new race
  }
}
