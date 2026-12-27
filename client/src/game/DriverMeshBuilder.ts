/** Low-poly driver built from primitives: swappable parts, two-bone arm IK, facial reactions and emotes. */
import * as THREE from 'three';
import { find, type DriverLook } from '../data/CharacterCatalog';
import { box, mat } from './TrackBuilder';

export type Pose = 'seated' | 'stand';
export interface DriverFrame {
  time: number;
  steer?: number;     // -1..1
  brake?: boolean;
  bump?: number;      // 0..1, how hard we were just jolted
  integrity?: number; // below 40 the driver panics
  emote?: string | null;
}
export interface Driver {
  root: THREE.Group;
  setPose(pose: Pose): void;
  update(frame: DriverFrame): void;
  dispose(): void;
}

const ARM = 0.37;
const UP = new THREE.Vector3(0, 1, 0);
const glow = (color: number) => mat(color, { emissive: color, emissiveIntensity: 0.7 });

/** The driver faces -z, like the truck. The origin is the hips when seated and the ground when standing. */
export function buildDriver(look: DriverLook, pose: Pose = 'seated'): Driver {
  const skinItem = find('skin', look.skinTone)!, outfit = find('outfit', look.outfitId)!;
  const head = find('head', look.helmetId)!, gloves = find('gloves', look.glovesId)!;
  const hair = find('hair', look.hairId)!, accessory = look.accessoryId;
  const skin = mat(skinItem.color), shirt = mat(outfit.color), pants = mat(outfit.pants!), dark = mat(0x111116), white = mat(0xffffff);
  const trim = outfit.trim === undefined ? shirt : ['hazmat', 'cyber'].includes(outfit.id) ? glow(outfit.trim) : mat(outfit.trim);

  const root = new THREE.Group(), body = new THREE.Group(), upper = new THREE.Group();
  root.add(body);
  body.add(upper);

  const sitting = new THREE.Group(), standing = new THREE.Group();
  for (const x of [-0.16, 0.16]) {
    sitting.add(box(0.2, 0.2, 0.55, pants, x, 0, -0.25), box(0.18, 0.5, 0.18, pants, x, -0.25, -0.5));
    standing.add(box(0.22, 0.85, 0.24, pants, x, -0.47, 0), box(0.24, 0.12, 0.38, dark, x, -0.89, -0.06));
  }
  body.add(sitting, standing);

  upper.add(box(0.6, 0.66, 0.34, shirt, 0, 0.35, 0), box(0.62, 0.08, 0.36, pants, 0, 0.04, 0));
  const front = -0.18;
  switch (outfit.id) {
    case 'tee': upper.add(box(0.2, 0.08, 0.02, skin, 0, 0.66, front)); break;
    case 'hoodie': upper.add(box(0.4, 0.3, 0.18, shirt, 0, 0.66, 0.22), box(0.34, 0.16, 0.03, mat(0x5c2e8c), 0, 0.22, front),
      box(0.03, 0.24, 0.02, trim, -0.07, 0.52, front), box(0.03, 0.24, 0.02, trim, 0.07, 0.52, front)); break;
    case 'vest': for (const x of [-0.2, 0.2]) upper.add(box(0.19, 0.64, 0.38, trim, x, 0.35, 0));
      upper.add(box(0.64, 0.07, 0.4, mat(0xdde3ea), 0, 0.24, 0)); break;
    case 'hazmat': upper.add(box(0.3, 0.2, 0.03, dark, 0, 0.45, front), box(0.1, 0.1, 0.02, trim, 0, 0.45, front - 0.02),
      box(0.44, 0.5, 0.18, mat(0x777c88), 0, 0.38, 0.27)); break;
    case 'cyber': for (const x of [-0.22, 0.22]) upper.add(box(0.035, 0.6, 0.02, trim, x, 0.36, front));
      upper.add(box(0.16, 0.16, 0.03, trim, 0, 0.45, front), box(0.62, 0.035, 0.37, trim, 0, 0.14, 0)); break;
    case 'armor': upper.add(box(0.5, 0.42, 0.08, shirt, 0, 0.45, front - 0.02), box(0.12, 0.12, 0.03, glow(0xff5a1f), 0, 0.48, front - 0.07));
      for (const x of [-0.4, 0.4]) upper.add(box(0.26, 0.16, 0.38, trim, x, 0.68, 0));
      break;
  }
  if (accessory === 'harness') {
    const strap = mat(find('accessory', 'harness')!.color);
    for (const x of [-0.17, 0.17]) upper.add(box(0.08, 0.66, 0.42, strap, x, 0.36, 0));
    upper.add(box(0.64, 0.09, 0.44, strap, 0, 0.3, 0), box(0.14, 0.14, 0.08, mat(0x8a8f99), 0, 0.3, front - 0.07));
  }

  const neck = new THREE.Group();
  neck.position.y = 0.7;
  upper.add(neck);
  neck.add(box(0.44, 0.46, 0.42, skin, 0, 0.26, 0), box(0.07, 0.11, 0.07, skin, 0, 0.23, -0.23));
  const face = -0.215;
  const eyes = [-0.1, 0.1].map((x) => {
    const eye = new THREE.Group();
    eye.position.set(x, 0.32, face);
    eye.add(box(0.1, 0.08, 0.02, white), box(0.04, 0.045, 0.02, dark, 0, 0, -0.012));
    neck.add(eye);
    return eye;
  });
  const brows = [-0.1, 0.1].map((x) => { const b = box(0.12, 0.03, 0.03, dark, x, 0.395, face); neck.add(b); return b; });
  const smirk = new THREE.Group();
  smirk.add(box(0.15, 0.03, 0.02, dark, 0, 0.11, face), box(0.04, 0.05, 0.02, dark, 0.09, 0.128, face));
  const gasp = box(0.11, 0.12, 0.02, mat(0x4a1410), 0, 0.1, face);
  neck.add(smirk, gasp, box(0.2, 0.035, 0.03, dark, 0, 0.165, face - 0.005));

  const covered = head.id === 'racing' || head.id === 'welding' || outfit.id === 'hazmat';
  if (hair.id !== 'bald' && !covered) {
    const h = mat(hair.color);
    neck.add(box(0.46, 0.3, 0.08, h, 0, 0.36, 0.22));
    for (const x of [-0.23, 0.23]) neck.add(box(0.04, 0.2, 0.26, h, x, 0.4, 0.06));
    if (head.id !== 'cap') {
      neck.add(box(0.47, 0.08, 0.45, h, 0, 0.52, 0.01));
      if (hair.id === 'quiff') neck.add(box(0.36, 0.14, 0.18, h, 0.02, 0.6, -0.13));
      if (hair.id === 'curly') for (let i = 0; i < 9; i++) neck.add(box(0.14, 0.13, 0.14, h, ((i % 3) - 1) * 0.16, 0.59 + (i % 2) * 0.03, (Math.floor(i / 3) - 1) * 0.14));
      if (hair.id === 'bun') neck.add(box(0.2, 0.18, 0.2, h, 0, 0.64, 0.05));
      if (hair.id === 'mohawk') for (let i = 0; i < 4; i++) neck.add(box(0.09, 0.2, 0.1, h, 0, 0.64, -0.15 + i * 0.1));
    }
  }

  if (outfit.id === 'hazmat') {
    const hood = shirt;
    neck.add(box(0.56, 0.1, 0.54, hood, 0, 0.56, 0), box(0.56, 0.56, 0.1, hood, 0, 0.27, 0.25));
    for (const x of [-0.26, 0.26]) neck.add(box(0.07, 0.56, 0.5, hood, x, 0.27, 0));
    neck.add(box(0.46, 0.22, 0.02, mat(0x55ff88, { emissive: 0x22aa55, transparent: true, opacity: 0.45 }), 0, 0.31, -0.27));
  }
  const paint = mat(head.color), second = mat(head.trim ?? head.color);
  if (outfit.id !== 'hazmat' || head.id === 'antenna') switch (head.id) {
    case 'cap': neck.add(box(0.48, 0.14, 0.46, paint, 0, 0.54, 0.01), box(0.36, 0.035, 0.24, paint, 0, 0.49, -0.33)); break;
    case 'racing': neck.add(box(0.54, 0.22, 0.52, paint, 0, 0.53, 0), box(0.54, 0.46, 0.14, paint, 0, 0.24, 0.22),
      box(0.08, 0.23, 0.53, second, 0, 0.535, 0), box(0.42, 0.14, 0.08, paint, 0, 0.04, -0.23));
      for (const x of [-0.26, 0.26]) neck.add(box(0.07, 0.46, 0.4, paint, x, 0.24, 0));
      break;
    case 'welding': neck.add(box(0.5, 0.14, 0.48, paint, 0, 0.54, 0), box(0.48, 0.34, 0.05, paint, 0, 0.63, -0.25), box(0.26, 0.1, 0.02, second, 0, 0.63, -0.285)); break;
    case 'antenna': neck.add(box(0.5, 0.05, 0.12, dark, 0, 0.6, 0));
      for (const x of [-0.14, 0.14]) neck.add(box(0.025, 0.26, 0.025, dark, x, 0.74, 0), box(0.11, 0.11, 0.11, glow(head.color), x, 0.9, 0));
      break;
  }
  if (head.id === 'shades') neck.add(box(0.42, 0.11, 0.03, paint, 0, 0.32, face - 0.035), box(0.46, 0.03, 0.03, paint, 0, 0.36, face - 0.02));
  if (head.id === 'visor') neck.add(box(0.48, 0.13, 0.05, glow(head.color), 0, 0.33, face - 0.045));

  const hand = gloves.id === 'none' ? skin : mat(gloves.color);
  const sleeve = outfit.id === 'tee' || outfit.id === 'vest' ? skin : shirt;
  const limb = new THREE.CylinderGeometry(0.075, 0.075, 1, 6).translate(0, 0.5, 0);
  const arms = [-1, 1].map((side) => {
    const a = new THREE.Mesh(limb, shirt), b = new THREE.Mesh(limb, sleeve), palm = new THREE.Group();
    palm.add(box(0.15, 0.15, 0.15, hand));
    if (gloves.id === 'tuner') palm.add(box(0.12, 0.08, 0.06, skin, 0, 0, -0.09));
    if (accessory === 'watch' && side === -1) palm.add(box(0.19, 0.07, 0.19, glow(find('accessory', 'watch')!.color), 0, 0.11, 0));
    upper.add(a, b, palm);
    return { side, a, b, palm, shoulder: new THREE.Vector3(side * 0.37, 0.6, 0) };
  });

  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.035, 6, 16), dark);
  wheel.position.set(0, 0.28, -0.52);
  upper.add(wheel);

  const target = new THREE.Vector3(), dir = new THREE.Vector3(), bend = new THREE.Vector3(), elbow = new THREE.Vector3();
  const segment = (m: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3) => {
    dir.subVectors(to, from);
    m.position.copy(from);
    m.scale.y = dir.length();
    m.quaternion.setFromUnitVectors(UP, dir.normalize());
  };
  /** Two equal bones: find the elbow that puts the hand on the target. */
  function reachFor(arm: (typeof arms)[number], x: number, y: number, z: number) {
    target.set(x, y, z).sub(arm.shoulder);
    const d = THREE.MathUtils.clamp(target.length(), 0.05, ARM * 2 - 0.001);
    target.setLength(d);
    const u = target.clone().normalize();
    bend.set(arm.side, -0.6, 0.35).addScaledVector(u, -bend.dot(u)).normalize();
    elbow.copy(arm.shoulder).addScaledVector(u, d / 2).addScaledVector(bend, Math.sqrt(ARM * ARM - (d / 2) ** 2));
    target.add(arm.shoulder);
    segment(arm.a, arm.shoulder, elbow);
    segment(arm.b, elbow, target);
    arm.palm.position.copy(target);
  }

  let current = pose;
  const setPose = (next: Pose) => {
    current = next;
    body.position.y = next === 'stand' ? 0.95 : 0;
    sitting.visible = wheel.visible = next === 'seated';
    standing.visible = next === 'stand';
  };

  function update(f: DriverFrame) {
    const t = f.time, seated = current === 'seated';
    const panic = (f.integrity ?? 100) < 40 || f.emote === 'panic';
    const [L, R] = arms;
    upper.rotation.set(seated && f.brake ? -0.2 : 0, 0, seated ? -(f.steer ?? 0) * 0.08 : 0);
    upper.position.y = (f.bump ?? 0) * 0.07 * Math.abs(Math.sin(t * 24)) + Math.sin(t * 2.4) * 0.008;
    neck.rotation.set((f.bump ?? 0) * 0.3 * Math.sin(t * 22) - (seated && f.brake ? 0.18 : 0), panic ? Math.sin(t * 19) * 0.3 : 0, 0);
    body.rotation.y = 0;

    if (seated) {
      const turn = (f.steer ?? 0) * 1.1;
      wheel.rotation.z = -turn;
      for (const arm of arms) {
        const phi = (arm.side > 0 ? 0 : Math.PI) - turn;
        reachFor(arm, Math.cos(phi) * 0.22, 0.28 + Math.sin(phi) * 0.22, -0.52);
      }
    } else {
      reachFor(L, -0.46, -0.05, 0);
      reachFor(R, 0.46, -0.05, 0);
      switch (f.emote) {
        case 'wave': reachFor(R, 0.72 + Math.sin(t * 8) * 0.18, 1.08, -0.1); break;
        case 'fist': reachFor(R, 0.45, 0.85 + Math.abs(Math.sin(t * 6)) * 0.42, -0.25); neck.rotation.x = -0.15; break;
        case 'dab': reachFor(R, 0.95, 1.05, 0); reachFor(L, 0.18, 0.85, -0.3); neck.rotation.set(-0.35, -0.3, -0.35); upper.rotation.z = -0.15; break;
        case 'salute': reachFor(R, 0.24, 1.04, -0.24); neck.rotation.x = 0.25; break;
        case 'panic':
          reachFor(L, -0.32, 1.02 + Math.sin(t * 15) * 0.14, -0.08);
          reachFor(R, 0.32, 1.02 - Math.sin(t * 15) * 0.14, -0.08);
          body.rotation.y = Math.sin(t * 7) * 0.5;
          body.position.y = 0.95 + Math.abs(Math.sin(t * 9)) * 0.14;
          break;
      }
      if (f.emote !== 'panic') body.position.y = 0.95;
    }

    const blink = !panic && t % 3.7 < 0.12;
    for (const eye of eyes) eye.scale.set(panic ? 1.35 : 1, panic ? 1.7 : blink ? 0.15 : 1, 1);
    brows.forEach((b, i) => { b.position.y = panic ? 0.44 : 0.395 + (i === 1 ? 0.015 : 0); b.rotation.z = panic ? (i ? -0.3 : 0.3) : 0; });
    smirk.visible = !panic;
    gasp.visible = panic;
  }

  setPose(pose);
  update({ time: 0 });
  return {
    root, setPose, update,
    dispose() {
      root.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      });
    },
  };
}
