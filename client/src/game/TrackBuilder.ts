/** Builds the low-poly world: road, terrain, scenery, pooled hazards, chain-free props and the summit UFO. */
import * as THREE from 'three';
import { HAZARDS, TRACK_LENGTH, ZONE_STARTS, curvatureAt, halfWidthAt, hazardD, worldAt, zoneAt, type Hazard, type HazardType } from '../../../shared/track';
import { BIOMES, BIOME_LEN, biomeIndex } from '../../../shared/biomes';
import { DIFFICULTY } from '../../../shared/DifficultyConfig';
import { FINISH_S } from '../../../shared/TruckPhysics';
import { buildScenery, grain } from './scenery';

export const mat = (color: number, extra: THREE.MeshLambertMaterialParameters = {}) =>
  new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });
export const box = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  return mesh;
};

const ASPHALT = [new THREE.Color(0x3b3a40), new THREE.Color(0x4a3f3a), new THREE.Color(0x414250)];

/** A strip that follows the road between two lateral offsets. */
function ribbon(d0: (s: number) => number, d1: (s: number) => number, y0: (s: number) => number, y1: (s: number) => number,
  color: (s: number) => THREE.Color, from: number, to: number, map?: THREE.Texture, step = 3, mottle = 0) {
  const pos: number[] = [], col: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let s = from, i = 0; s <= to; s += step, i++) {
    const a = worldAt(s, d0(s)), b = worldAt(s, d1(s)), c = color(s);
    pos.push(a.x, a.y + y0(s), a.z, b.x, b.y + y1(s), b.z);
    // Broad patches of lighter and darker earth, keyed to world position so strips meet cleanly.
    for (const q of [a, b]) {
      const k = 1 + mottle * (Math.sin(q.x * 0.13 + q.z * 0.07) * Math.sin(q.z * 0.17 - q.x * 0.05) + 0.4 * Math.sin(q.x * 0.61 + q.z * 0.53));
      col.push(c.r * k, c.g * k, c.b * k);
    }
    uv.push(d0(s) / 9, s / 9, d1(s) / 9, s / 9);
    if (s + step <= to) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, map: map ?? null }));
}

const ground = (s: number) => {
  const i = biomeIndex(s), next = BIOMES[Math.min(i + 1, BIOMES.length - 1)];
  const c = new THREE.Color(BIOMES[i].ground).lerp(new THREE.Color(next.ground), THREE.MathUtils.smoothstep(s, (i + 1) * BIOME_LEN - 30, (i + 1) * BIOME_LEN));
  return c.multiplyScalar(1 + 0.07 * Math.sin(s * 1.7));
};

/** How far the terrain may reach: the inside of a hairpin must stop short of the turn's centre, or it folds over itself. */
function reach(s: number, side: number) {
  let tightest = 1 / 45;
  for (let k = -18; k <= 18; k += 3) tightest = Math.max(tightest, side * curvatureAt(s + k));
  return Math.max(2, Math.min(36, 0.85 / tightest - halfWidthAt(s) - 4));
}

function buildHazardMesh(type: HazardType): THREE.Object3D {
  const g = new THREE.Group();
  switch (type) {
    case 'cone': {
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.2, 8), mat(0xff6a1a));
      c.position.y = 0.6;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 0.18, 8), mat(0xffffff));
      band.position.y = 0.6;
      g.add(c, band, box(0.9, 0.1, 0.9, mat(0x222222), 0, 0.05));
      break;
    }
    case 'barricade':
      for (let i = 0; i < 6; i++) g.add(box(0.54, 0.5, 0.3, mat(i % 2 ? 0xffffff : 0xd8262c), -1.35 + i * 0.54, 1));
      g.add(box(0.15, 1.1, 0.6, mat(0x333333), -1.3, 0.55), box(0.15, 1.1, 0.6, mat(0x333333), 1.3, 0.55));
      break;
    case 'wreck':
      g.add(box(2.4, 0.8, 4, mat(0x8a3b24), 0, 0.7), box(2.1, 0.8, 1.8, mat(0x5e2a1c), 0, 1.45, 0.4));
      for (const x of [-1.2, 1.2]) for (const z of [-1.3, 1.3]) g.add(box(0.35, 0.7, 0.7, mat(0x111111), x, 0.35, z));
      g.rotation.y = 0.25;
      break;
    case 'bump':
      for (let i = 0; i < 14; i++) g.add(box(1, 0.28, 1.3, mat(i % 2 ? 0x222222 : 0xffd21f), -6.5 + i, 0.1));
      break;
    case 'pothole': {
      const hole = new THREE.Mesh(new THREE.CircleGeometry(1.3, 9), mat(0x0c0a0a));
      hole.rotation.x = -Math.PI / 2;
      hole.position.y = 0.06;
      const rim = new THREE.Mesh(new THREE.RingGeometry(1.25, 1.65, 9), mat(0x8b7a66));
      rim.rotation.x = -Math.PI / 2;
      rim.position.y = 0.07;
      g.add(hole, rim);
      break;
    }
    case 'slab': {
      const s = box(3, 0.9, 1.8, mat(0xb8b5ad), 0, 0.45);
      s.rotation.set(0.1, 0.3, 0.12);
      g.add(s);
      break;
    }
    case 'slick': {
      const p = new THREE.Mesh(new THREE.CircleGeometry(2.6, 14), mat(0x2b3c8f, { transparent: true, opacity: 0.75 }));
      p.rotation.x = -Math.PI / 2;
      p.scale.y = 1.7;
      p.position.y = 0.08;
      g.add(p);
      break;
    }
    case 'debris':
      for (const [x, y, z, r] of [[0, 0.4, 0, 0.6], [0.6, 0.25, 0.4, 0.35], [-0.5, 0.2, -0.4, 0.3]]) {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), mat(0x77695f));
        rock.position.set(x, y, z);
        g.add(rock);
      }
      break;
    case 'donut': {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.32, 8, 14), mat(0xff6fb5, { emissive: 0x551133 }));
      ring.position.y = 1.2;
      g.add(ring);
      break;
    }
    case 'chicken':
      g.add(box(0.7, 0.6, 0.9, mat(0xffffff), 0, 0.6), box(0.4, 0.45, 0.4, mat(0xffffff), 0, 1.1, -0.45),
        box(0.15, 0.2, 0.25, mat(0xffa31a), 0, 1.05, -0.75), box(0.1, 0.22, 0.25, mat(0xd8262c), 0, 1.42, -0.45));
      break;
    case 'boulder':
      g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(1.5, 0), mat(0x8a6a52)));
      break;
  }
  return g;
}

/** Forest cameo: an original character, a grandpa with a big drum. */
export const DRUMMER_S = 3700;

function buildDrummer() {
  const g = new THREE.Group(), skin = mat(0xa86b45), white = mat(0xf4f1e8);
  g.add(box(0.3, 0.9, 0.3, skin, -0.25, 0.45), box(0.3, 0.9, 0.3, skin, 0.25, 0.45), // legs
    box(0.95, 0.6, 0.55, white, 0, 1.1), // veshti
    box(0.85, 0.9, 0.45, mat(0xe8462f), 0, 1.85), // shirt
    box(0.6, 0.6, 0.55, skin, 0, 2.62), // head
    box(0.75, 0.25, 0.7, mat(0xffd21f), 0, 3.02), // turban
    box(0.55, 0.12, 0.08, white, 0, 2.5, 0.31), // moustache
    box(0.1, 0.08, 0.05, mat(0x111111), -0.15, 2.72, 0.29), box(0.1, 0.08, 0.05, mat(0x111111), 0.15, 2.72, 0.29));
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.35, 14), mat(0x8a3b24));
  drum.rotation.x = Math.PI / 2;
  drum.position.set(0, 1.55, 0.5);
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.56, 14), white);
  face.position.set(0, 1.55, 0.69);
  const arms = [-1, 1].map((side) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.55, 2.15, 0);
    arm.add(box(0.2, 0.2, 0.8, skin, 0, 0, 0.4), box(0.08, 0.08, 0.7, mat(0x5e3a1c), -side * 0.15, 0, 1));
    g.add(arm);
    return arm;
  });
  g.add(drum, face);
  g.scale.setScalar(1.6);
  return { g, arms };
}

export class TrackBuilder {
  readonly group = new THREE.Group();
  private pool = new Map<HazardType, THREE.Object3D[]>();
  private live = new Map<number, THREE.Object3D>();
  private ufo = new THREE.Group();
  private beam!: THREE.Mesh;
  private drummer = buildDrummer();

  constructor() {
    this.buildRoad();
    buildScenery(this.group, reach);
    this.buildSummit();
    const d = halfWidthAt(DRUMMER_S) + 1.8, p = worldAt(DRUMMER_S, -d);
    this.drummer.g.position.set(p.x, p.y - 0.1, p.z);
    this.drummer.g.rotation.y = -p.heading + 0.5; // turned toward oncoming lorries
    this.group.add(this.drummer.g);
  }

  private buildRoad() {
    const CHUNK = 150, tar = grain(215, 70, 3800), soil = grain(218, 65, 3200);
    // Chunks let the camera frustum skip road that is out of sight.
    for (let from = -60; from < TRACK_LENGTH + 60; from += CHUNK) {
      const to = from + CHUNK, hw = halfWidthAt, mid = (s: number) => ASPHALT[zoneAt(s)];
      const shoulder = (s: number) => hw(s) + 4;
      this.group.add(ribbon((s) => -hw(s), hw, () => 0, () => 0, mid, from, to, tar));
      for (const side of [-1, 1]) {
        this.group.add(ribbon((s) => side * hw(s), (s) => side * shoulder(s), () => -0.02, () => -0.3, (s) => ground(s).clone().multiplyScalar(0.85), from, to, tar));
        const far = (s: number) => side * (shoulder(s) + reach(s, side));
        const drop = (s: number) => -0.3 - [0.5, 9, 26][zoneAt(s)] * (reach(s, side) / 36);
        // Split across its width so the colour patches have somewhere to live.
        for (let j = 0; j < 4; j++) {
          const at = (f: number) => (s: number) => side * (shoulder(s) + reach(s, side) * f);
          const low = (f: number) => (s: number) => -0.3 + (drop(s) + 0.3) * f;
          this.group.add(ribbon(at(j / 4), at((j + 1) / 4), low(j / 4), low((j + 1) / 4), ground, from, to, soil, 3, 0.17));
        }
        // Cliff faces under the climbing sections, so upper switchbacks don't appear to float.
        if (to > ZONE_STARTS[1])
          this.group.add(ribbon(far, far, drop, (s) => drop(s) - (s > ZONE_STARTS[1] ? 60 : 12), (s) => ground(s).clone().multiplyScalar(0.7), from, to, soil));
        this.group.add(ribbon((s) => side * (hw(s) - 0.45), (s) => side * (hw(s) - 0.2), () => 0.03, () => 0.03, () => new THREE.Color(0xf2efe6), from, to));
      }
    }
    const dash = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.04, 2.6), mat(0xffd21f), Math.floor(FINISH_S / 7));
    const rail = new THREE.InstancedMesh(new THREE.BoxGeometry(0.25, 0.7, 2.9), mat(0xc9ccd4), Math.ceil((FINISH_S - ZONE_STARTS[1]) / 3) * 2);
    const o = new THREE.Object3D();
    const set = (mesh: THREE.InstancedMesh, i: number, s: number, d: number, y: number) => {
      const p = worldAt(s, d);
      o.position.set(p.x, p.y + y, p.z);
      o.rotation.set(0, -p.heading, 0);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    };
    for (let i = 0; i < dash.count; i++) set(dash, i, i * 7, 0, 0.04);
    let n = 0;
    for (let s = ZONE_STARTS[1]; s < FINISH_S; s += 3)
      for (const side of [-1, 1]) set(rail, n++, s, side * (halfWidthAt(s) + 0.2), 0.45);
    rail.count = n;
    this.group.add(dash, rail);
  }

  private buildSummit() {
    const p = worldAt(FINISH_S + 8);
    const hull = new THREE.Mesh(new THREE.SphereGeometry(8, 16, 8), mat(0x9aa4b8, { emissive: 0x223344 }));
    hull.scale.y = 0.24;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(3.2, 12, 8), mat(0x6dffb0, { emissive: 0x1f8a55 }));
    dome.position.y = 1.2;
    this.ufo.add(hull, dome);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      this.ufo.add(box(0.7, 0.7, 0.7, mat(0xfff27a, { emissive: 0xfff27a }), Math.cos(a) * 7.2, -0.5, Math.sin(a) * 7.2));
    }
    this.ufo.position.set(p.x, p.y + 11, p.z);
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 6.5, 11, 20, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x4dff88, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
    this.beam.position.set(p.x, p.y + 5.5, p.z);
    this.group.add(this.ufo, this.beam);
  }

  /** Show only hazards near the camera, recycling meshes. */
  update(focus: number, clock: number, struck: Set<number>, diff = 1) {
    const near = (h: Hazard) => (h.level ?? 0) <= diff && h.s > focus - 30 && h.s < focus + 170 && !(['cone', 'donut', 'chicken'].includes(h.type) && struck.has(h.id));
    for (const [id, mesh] of this.live)
      if (!near(HAZARDS[id])) {
        mesh.visible = false;
        this.pool.get(HAZARDS[id].type)!.push(mesh);
        this.live.delete(id);
      }
    for (const h of HAZARDS) {
      if (!near(h)) continue;
      let mesh = this.live.get(h.id);
      if (!mesh) {
        const free = this.pool.get(h.type) ?? this.pool.set(h.type, []).get(h.type)!;
        mesh = free.pop();
        if (!mesh) { mesh = buildHazardMesh(h.type); this.group.add(mesh); }
        mesh.visible = true;
        this.live.set(h.id, mesh);
      }
      const d = hazardD(h, clock * DIFFICULTY[diff].boulder), p = worldAt(h.s, d);
      mesh.position.set(p.x, p.y, p.z);
      if (h.type === 'boulder') {
        mesh.position.y += 1.4 + Math.abs(Math.sin(clock * h.freq! * 3 + h.phase!)) * 1.1;
        mesh.rotation.set(0, -p.heading, -d / 1.4);
      } else if (h.type !== 'wreck') mesh.rotation.y = -p.heading;
    }
    this.drummer.arms.forEach((arm, i) => (arm.rotation.x = -0.5 + Math.abs(Math.sin(clock * 5.7 + i * 1.57)) * 0.9));
    this.ufo.rotation.y = clock * 0.8;
    this.ufo.position.y += Math.sin(clock * 2) * 0.01;
    (this.beam.material as THREE.MeshBasicMaterial).opacity = 0.2 + 0.07 * Math.sin(clock * 5);
  }
}
