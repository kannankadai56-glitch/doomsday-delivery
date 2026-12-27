import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { DriverLook } from '../data/CharacterCatalog';
import { buildDriver, type Driver } from './DriverMeshBuilder';
import { box, mat } from './TrackBuilder';

export interface TruckView {
  root: THREE.Group; body: THREE.Group; bomb: THREE.Group; skin: THREE.MeshLambertMaterial; glow: THREE.MeshLambertMaterial;
  wheels: THREE.Object3D[]; front: THREE.Object3D[]; brakeLamp: THREE.MeshLambertMaterial; headLamp: THREE.MeshLambertMaterial;
  headBeam: THREE.Group; driver: Driver; lookKey: string; beam: THREE.Mesh; puff: number; dispose(): void;
}

/** Where the driver sits: right-hand drive, as in Chennai. */
export const SEAT = new THREE.Vector3(0.5, 1.55, -1.55);

// Shared by every truck, so they are made once.
const dark = mat(0x1d1d22), steel = mat(0x8f95a3), chrome = mat(0xdfe6f0, { emissive: 0x333844 }), wood = mat(0x6b4a2f);
const yellow = mat(0xffc81f, { emissive: 0x3a2a00 }), green = mat(0x14995a), pink = mat(0xe8327d), white = mat(0xf7f1e3), orange = mat(0xff8a00, { emissive: 0x442200 });

const signs = new Map<string, THREE.MeshBasicMaterial>();
/** A hand-painted lorry board, drawn on a canvas so there are no image files to ship. */
function sign(text: string, w: number, h: number, bg: string, fg: string) {
  let m = signs.get(text);
  if (!m) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = Math.round((512 * h) / w);
    const g = c.getContext('2d')!;
    g.fillStyle = bg;
    g.fillRect(0, 0, c.width, c.height);
    g.strokeStyle = fg;
    g.lineWidth = 8;
    g.strokeRect(8, 8, c.width - 16, c.height - 16);
    g.fillStyle = fg;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `900 ${Math.round(c.height * 0.58)}px Impact, "Arial Black", sans-serif`;
    g.fillText(text, c.width / 2, c.height / 2 + 4, c.width - 48);
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    signs.set(text, (m = new THREE.MeshBasicMaterial({ map })));
  }
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
}

/** Joins parts that share a material into one mesh: lots of detail, few draw calls. */
function merge(parts: THREE.Mesh[], into: THREE.Group) {
  const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  for (const p of parts) {
    p.updateMatrix();
    const m = p.material as THREE.Material, list = buckets.get(m) ?? [];
    list.push(p.geometry.applyMatrix4(p.matrix));
    buckets.set(m, list);
  }
  for (const [m, list] of buckets) {
    into.add(new THREE.Mesh(mergeGeometries(list), m));
    for (const g of list) g.dispose();
  }
}

const disc = (r: number, d: number, m: THREE.Material, x: number, y: number, z: number, axis: 'x' | 'z' = 'z') => {
  const g = new THREE.CylinderGeometry(r, r, d, 14);
  if (axis === 'z') g.rotateX(Math.PI / 2); else g.rotateZ(Math.PI / 2);
  const mesh = new THREE.Mesh(g, m);
  mesh.position.set(x, y, z);
  return mesh;
};

export function buildTruck(color: number, look: DriverLook): TruckView {
  const root = new THREE.Group(), body = new THREE.Group(), skin = mat(color);
  const brakeLamp = mat(0xff3030, { emissive: 0x551111 }), headLamp = mat(0xfff4c2, { emissive: 0x776a30 });
  const glass = mat(0x8fd8ff, { emissive: 0x1b4a63, transparent: true, opacity: 0.22, depthWrite: false });
  root.add(body);
  // The truck faces -z, matching the road's forward direction.
  const parts: THREE.Mesh[] = [
    box(1.7, 0.3, 5.1, dark, 0, 0.82, 0.15), // chassis
    // Cab: open above the waist so the driver shows from every side.
    box(2.4, 0.8, 1.6, skin, 0, 1.38, -1.75), box(2.55, 0.16, 1.75, skin, 0, 3.0, -1.75),
    box(2.44, 0.1, 1.64, yellow, 0, 1.73, -1.75), box(2.43, 0.09, 1.63, white, 0, 1.2, -1.75),
    box(2.6, 0.1, 0.3, yellow, 0, 2.93, -2.66), // sun visor
    box(0.08, 1.15, 0.08, skin, 0, 2.34, -2.52), // split windscreen
    // Face: grille, bumper with hazard stripes.
    box(1.15, 0.5, 0.06, dark, 0, 1.38, -2.57), box(2.65, 0.28, 0.25, chrome, 0, 0.86, -2.66),
    // Cargo bed with low painted boards, so the bomb stays in view.
    box(2.6, 0.18, 3.3, wood, 0, 1.12, 1.05), box(2.6, 0.62, 0.12, skin, 0, 1.45, 2.7), box(2.7, 0.08, 0.18, yellow, 0, 1.8, 2.7),
    box(2.6, 0.45, 0.12, skin, 0, 1.4, -0.66),
    box(2.3, 0.14, 0.12, dark, 0, 0.72, 2.72), // rear bumper
  ];
  for (let i = 0; i < 5; i++) parts.push(box(1.05, 0.04, 0.05, chrome, 0, 1.18 + i * 0.1, -2.61));
  for (let i = -2; i <= 2; i++) parts.push(box(0.24, 0.2, 0.02, i % 2 ? dark : yellow, i * 0.5, 0.86, -2.8));
  for (const x of [-1.14, 1.14]) for (const z of [-2.49, -1.01]) parts.push(box(0.14, 1.17, 0.14, skin, x, 2.34, z));
  for (const x of [-0.9, 0.9]) {
    parts.push(disc(0.24, 0.1, chrome, x, 1.38, -2.57), disc(0.17, 0.14, headLamp, x, 1.38, -2.59),
      box(0.4, 0.22, 0.08, brakeLamp, x, 1.0, 2.78), box(0.18, 0.12, 0.06, orange, x * 1.18, 1.68, -2.58));
  }
  for (const x of [-1, 1]) {
    // Side boards with painted diamonds, mirrors, steps and mudguards.
    parts.push(box(0.12, 0.5, 3.3, skin, x * 1.3, 1.42, 1.05), box(0.15, 0.08, 3.34, yellow, x * 1.3, 1.69, 1.05),
      box(0.5, 0.05, 0.05, dark, x * 1.4, 2.25, -2.45), box(0.08, 0.42, 0.24, dark, x * 1.66, 2.3, -2.45),
      box(0.3, 0.07, 0.6, steel, x * 1.32, 0.72, -0.9),
      box(0.52, 0.1, 1.25, dark, x * 1.27, 1.16, -1.7), box(0.52, 0.1, 2.5, dark, x * 1.27, 1.16, 1.5),
      box(0.46, 0.55, 0.05, dark, x * 1.25, 0.62, 2.82), box(0.3, 0.07, 0.02, white, x * 1.25, 0.55, 2.855));
    [pink, green, white, green, pink].forEach((m, i) => {
      const d = box(0.04, 0.22, 0.22, m, x * 1.375, 1.42, -0.15 + i * 0.6);
      d.rotation.x = Math.PI / 4;
      parts.push(d);
    });
  }
  // Exhaust stack behind the cab, on the side away from the driver.
  parts.push(disc(0.11, 0.1, chrome, -1.05, 3.12, -0.82, 'x'), box(0.14, 2.2, 0.14, steel, -1.05, 2.0, -0.82));
  // Marigold garland swinging across the windscreen, and roof marker lamps.
  for (let i = 0; i <= 14; i++) {
    const f = i / 14, flower = new THREE.Mesh(new THREE.SphereGeometry(0.085, 6, 4), i % 3 ? orange : yellow);
    flower.position.set(-1.1 + f * 2.2, 2.86 - Math.sin(f * Math.PI) * 0.3, -2.6);
    parts.push(flower);
  }
  for (let i = -2; i <= 2; i++) parts.push(box(0.16, 0.1, 0.12, i % 2 ? green : orange, i * 0.52, 3.55, -2.45));
  parts.push(box(2.3, 0.45, 0.1, pink, 0, 3.3, -2.45)); // crown board
  merge(parts, body);

  const boards: [THREE.Mesh, number, number, number, number][] = [
    [sign('DOOMSDAY EXPRESS', 2.15, 0.36, '#14995a', '#fff3a0'), 0, 3.3, -2.51, Math.PI],
    [sign('GOD IS GREAT', 2.15, 0.36, '#14995a', '#fff3a0'), 0, 3.3, -2.39, 0],
    [sign('SOUND HORN', 1.9, 0.3, '#ffc81f', '#b3141b'), 0, 1.6, 2.765, 0],
    [sign('OK  TATA  BYE', 1.25, 0.26, '#f7f1e3', '#14559a'), 0, 1.27, 2.765, 0],
    [sign('TN 38 BOOM', 0.7, 0.18, '#ffc81f', '#111111'), 0, 0.72, 2.79, 0],
  ];
  for (const [m, x, y, z, turn] of boards) {
    m.position.set(x, y, z);
    m.rotation.y = turn;
    body.add(m);
  }
  body.add(box(2.2, 1.17, 0.04, glass, 0, 2.34, -2.52));

  // Wheels: each has a pivot for steering and a spinner for rolling.
  const wheels: THREE.Object3D[] = [], front: THREE.Object3D[] = [];
  const tyre = new THREE.CylinderGeometry(0.55, 0.55, 0.45, 14).rotateZ(Math.PI / 2);
  const hub = new THREE.CylinderGeometry(0.27, 0.27, 0.49, 8).rotateZ(Math.PI / 2);
  const spoke = new THREE.BoxGeometry(0.52, 0.42, 0.09);
  for (const x of [-1.25, 1.25]) for (const z of [-1.7, 0.9, 2.1]) {
    const pivot = new THREE.Group(), spin = new THREE.Group();
    pivot.position.set(x, 0.55, z);
    spin.add(new THREE.Mesh(tyre, dark), new THREE.Mesh(hub, chrome), new THREE.Mesh(spoke, yellow));
    pivot.add(spin);
    root.add(pivot);
    wheels.push(spin);
    if (z < 0) front.push(pivot);
  }

  const bomb = new THREE.Group(), glow = mat(0x3f4a3a, { emissive: 0x33ff66, emissiveIntensity: 0.5 });
  const shell = new THREE.Mesh(new THREE.CapsuleGeometry(0.7, 1.3, 4, 14).rotateX(Math.PI / 2), mat(0x4c5648));
  shell.position.y = 0.75;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.74, 0.45, 16).rotateX(Math.PI / 2), glow);
  band.position.y = 0.75;
  bomb.add(shell, band, box(0.1, 1.5, 0.6, yellow, 0, 0.75, 1.25), box(1.5, 0.1, 0.6, yellow, 0, 0.75, 1.25));
  for (const z of [-0.6, 0.6]) bomb.add(box(1.7, 0.1, 0.16, steel, 0, 1.47, z), box(0.1, 1.45, 0.16, steel, -0.82, 0.75, z), box(0.1, 1.45, 0.16, steel, 0.82, 0.75, z));
  bomb.position.set(0, 1.2, 0.95);

  // Headlight beams, shown only in the dark.
  const headBeam = new THREE.Group();
  const cone = new THREE.ConeGeometry(1.1, 7, 12, 1, true).rotateX(Math.PI / 2);
  const haze = new THREE.MeshBasicMaterial({ color: 0xfff1b0, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false });
  for (const x of [-0.9, 0.9]) {
    const c = new THREE.Mesh(cone, haze);
    c.position.set(x, 1.38, -6.1);
    headBeam.add(c);
  }
  headBeam.visible = false;

  const driver = buildDriver(look);
  driver.root.position.copy(SEAT);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.3, 9, 18, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x4dff88, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false }));
  beam.position.set(3, 4.5, 0);
  beam.visible = false;
  body.add(bomb, driver.root, headBeam);
  root.add(beam);

  const dispose = () => {
    driver.dispose(); // first, and detached, so the sweep below only sees truck parts
    body.remove(driver.root);
    root.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    for (const m of [skin, brakeLamp, headLamp, glass, glow, haze, beam.material]) m.dispose();
  };
  return { root, body, bomb, skin, glow, wheels, front, brakeLamp, headLamp, headBeam, driver, lookKey: JSON.stringify(look), beam, puff: 0, dispose };
}
