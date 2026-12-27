/** Procedural scenery: textured ground, per-biome plants and buildings, distant ridges and a graded sky. No asset files. */
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TRACK_LENGTH, halfWidthAt, worldAt, zoneAt } from '../../../shared/track';
import { BIOME_LEN, biomeIndex } from '../../../shared/biomes';

let seed = 7;
const r = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const between = (a: number, b: number) => a + r() * (b - a);

/** Speckled greyscale tile, multiplied over the vertex colours so flat ground gets grain. */
export function grain(base: number, spread: number, dots: number) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = `rgb(${base},${base},${base})`;
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < dots; i++) {
    const v = Math.max(0, Math.min(255, base + Math.round(between(-spread, spread)))), size = between(1, 4);
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(r() * 128, r() * 128, size, size);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Paint a geometry one colour (shaded darker toward its base) so several parts merge into one draw call. */
function part(geo: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0, jitter = 0, smooth = false) {
  let g = geo.index ? geo.toNonIndexed() : geo;
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  if (jitter) {
    // Displace by position, so vertices shared between faces move together.
    for (let i = 0; i < p.count; i++) {
      const k = 1 + jitter * Math.sin(p.getX(i) * 7.1 + p.getY(i) * 13.7 + p.getZ(i) * 5.3);
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
    }
  }
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!, c = new THREE.Color(color), col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const shade = 0.72 + 0.28 * ((p.getY(i) - min.y) / Math.max(0.001, max.y - min.y));
    col.set([c.r * shade, c.g * shade, c.b * shade], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.deleteAttribute('uv');
  if (smooth) {
    // Weld shared corners so light rolls softly over leaves and stone.
    g.deleteAttribute('normal');
    const welded = mergeVertices(g);
    welded.computeVertexNormals();
    g = welded.toNonIndexed();
  } else g.computeVertexNormals();
  return g.translate(x, y, z);
}
const join = (...parts: THREE.BufferGeometry[]) => mergeGeometries(parts)!;
const cyl = (top: number, bottom: number, h: number, sides = 6) => new THREE.CylinderGeometry(top, bottom, h, sides);
const cone = (rad: number, h: number, sides = 8) => new THREE.ConeGeometry(rad, h, sides);
const blob = (rad: number) => new THREE.IcosahedronGeometry(rad, 1);
const rock = (rad: number) => new THREE.DodecahedronGeometry(rad, 0);
const slab = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

const pine = (leaf: number, snow?: number) => join(part(cyl(0.12, 0.3, 4.2, 7), 0x4d3524, 0, 2.1),
  ...[0, 1, 2, 3, 4, 5].map((i) => part(new THREE.ConeGeometry(1.7 - i * 0.24, 1.35, 11, 2, true), snow && i > 3 ? snow : leaf, 0, 1.6 + i * 0.66, 0, 0.13)));
const broadleaf = () => join(part(cyl(0.2, 0.42, 2.8, 8), 0x5c4330, 0, 1.4),
  part(cyl(0.07, 0.14, 1.5, 5).rotateZ(-0.8), 0x5c4330, 0.55, 2.6), part(cyl(0.07, 0.13, 1.4, 5).rotateZ(0.85), 0x5c4330, -0.5, 2.5),
  ...([[0, 3.8, 0, 1.3, 0x3d6b2c], [1.15, 3.2, 0.3, 0.95, 0x4a7a33], [-1.1, 3.3, -0.3, 1, 0x335a27], [0.2, 3.2, 1, 0.85, 0x446f2f], [-0.2, 3.4, -1, 0.9, 0x3a6129]] as const)
    .map(([x, y, z, k, c]) => part(blob(k), c, x, y, z, 0.2, true)));
const bush = (color: number) => join(part(blob(0.6), color, 0, 0.35, 0, 0.25, true), part(blob(0.42), color, 0.55, 0.25, 0.2, 0.25, true), part(blob(0.4), color, -0.5, 0.22, -0.2, 0.25, true));
const tuft = (color: number) => join(...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) =>
  part(new THREE.ConeGeometry(0.045, 0.55 + (i % 3) * 0.18, 3, 1, true).translate(0, 0.3, 0).rotateZ(((i % 4) - 1.5) * 0.28).rotateY(i * 2.4), color, Math.cos(i * 2.4) * 0.16, 0, Math.sin(i * 2.4) * 0.16)));
const cactus = () => join(part(cyl(0.3, 0.34, 3.2, 8), 0x3f7d3a, 0, 1.6), part(blob(0.3), 0x4a8c42, 0, 3.2),
  part(slab(0.8, 0.26, 0.26), 0x3f7d3a, 0.55, 1.5), part(cyl(0.18, 0.2, 1.2, 7), 0x3f7d3a, 0.9, 2.05), part(blob(0.18), 0x4a8c42, 0.9, 2.65),
  part(slab(0.7, 0.24, 0.24), 0x3f7d3a, -0.5, 2.1), part(cyl(0.16, 0.18, 0.8, 7), 0x3f7d3a, -0.8, 2.5));
const boulder = (color: number) => join(part(rock(1.3).scale(1.15, 0.8, 1), color, 0, 0.45, 0, 0.3), part(rock(0.6), color, 1.3, 0.2, 0.4, 0.3), part(rock(0.3), color, -1.3, 0.1, -0.5, 0.3));
const dune = () => part(new THREE.SphereGeometry(5, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.8, 0.26, 1.1), 0xd9ae70, 0, 0, 0, 0.035, true);
const lamp = () => join(part(cyl(0.08, 0.12, 6), 0x4a4d55, 0, 3), part(slab(1.3, 0.09, 0.09), 0x4a4d55, 0.6, 6), part(slab(0.5, 0.16, 0.28), 0xfff1b0, 1.2, 5.92));
const palm = () => join(
  ...[0, 1, 2, 3, 4, 5].map((i) => part(cyl(0.15 + (5 - i) * 0.018, 0.19 + (5 - i) * 0.018, 0.85, 8), i % 2 ? 0x7a5c3b : 0x6d5034, i * i * 0.022, 0.4 + i * 0.8)),
  ...[0, 1, 2, 3, 4, 5, 6, 7, 8].flatMap((i) => [
    part(cone(0.3, 1.7, 4).scale(1, 1, 0.16).rotateZ(-1.3).translate(0.8, 0.2, 0).rotateY(i * 0.7), 0x3f7f35, 0.55, 4.8),
    part(cone(0.2, 1.4, 4).scale(1, 1, 0.16).rotateZ(-2.2).translate(1.95, 0, 0).rotateY(i * 0.7), 0x56913c, 0.55, 4.8)]));
const crystal = (color: number) => join(part(cone(0.5, 3, 5), color, 0, 1.5), part(cone(0.3, 1.8, 5).rotateZ(-0.45), color, 0.6, 0.8), part(cone(0.25, 1.4, 5).rotateZ(0.5), color, -0.55, 0.6));
const shroom = () => join(part(cyl(0.16, 0.26, 2), 0x8f86b8, 0, 1), part(new THREE.SphereGeometry(1.1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0xb36bff, 0, 1.9));

/** A facade with a grid of windows, some lit. */
function facade(wall: string) {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = wall;
  g.fillRect(0, 0, 64, 128);
  for (let y = 6; y < 112; y += 14) {
    g.fillStyle = 'rgba(0,0,0,.18)';
    g.fillRect(0, y + 10, 64, 2);
    for (let x = 5; x < 60; x += 15) {
      g.fillStyle = r() < 0.18 ? '#ffe29a' : r() < 0.5 ? '#3d5266' : '#58748c';
      g.fillRect(x, y, 9, 9);
    }
  }
  g.fillStyle = ['#c8442c', '#1f8f66', '#2f5fa8', '#d9a514'][Math.floor(r() * 4)]; // shop front
  g.fillRect(0, 114, 64, 14);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A jagged mountain: a subdivided cone with noisy sides and an optional snow cap. */
function ridge(color: number, snow: boolean) {
  const g = new THREE.ConeGeometry(45, 70, 40, 18).toNonIndexed(), p = g.getAttribute('position') as THREE.BufferAttribute;
  const col = new Float32Array(p.count * 3), base = new THREE.Color(color), white = new THREE.Color(0xf2f6ff), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.2 * Math.sin(x * 0.21 + y * 0.13) + 0.12 * Math.sin(z * 0.37 - y * 0.29) + 0.07 * Math.sin(x * 0.83 + z * 0.71) + 0.04 * Math.sin(y * 1.1 + x * 1.7);
    p.setXYZ(i, x * k, y + (y < 34 ? 4 * Math.sin(x * 0.3 + z * 0.2) : 0), z * k);
    c.copy(snow && y + 5 * Math.sin(x * 0.4 + z * 0.3) + 4 * Math.sin(x * 1.3 - z * 0.9) > 9 ? white : base).multiplyScalar(0.8 + 0.2 * (y / 70 + 0.5) + 0.08 * Math.sin(y * 0.9 + Math.sin(x * 0.3) * 2));
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.deleteAttribute('uv');
  g.computeVertexNormals();
  return g;
}

export function buildScenery(group: THREE.Group, reach: (s: number, side: number) => number) {
  seed = 7;
  const painted = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  // Soft contact shadows: far cheaper on a phone than real shadow maps.
  const sc = document.createElement('canvas');
  sc.width = sc.height = 64;
  const sg = sc.getContext('2d')!, fade = sg.createRadialGradient(32, 32, 4, 32, 32, 32);
  fade.addColorStop(0, 'rgba(0,0,0,.5)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  sg.fillStyle = fade;
  sg.fillRect(0, 0, 64, 64);
  const shade = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const disc = new THREE.PlaneGeometry(3.6, 3.6).rotateX(-Math.PI / 2);
  const up = new THREE.Vector3(0, 1, 0), normal = new THREE.Vector3(), along = new THREE.Vector3(), flat = new THREE.Object3D();
  const shining = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: 0x553388 });
  const o = new THREE.Object3D(), tint = new THREE.Color();

  /** Height of the terrain at lateral distance d, matching the ribbons. */
  const floor = (s: number, d: number) => {
    const past = Math.max(0, Math.abs(d) - halfWidthAt(s) - 4) / 36;
    return worldAt(s, d).y - 0.3 - [0.5, 9, 26][zoneAt(s)] * past;
  };

  interface Plan { shadow?: number; count: number; near?: number; far?: number; min?: number; max?: number; glow?: boolean; vary?: number }
  const scatter = (biome: number, geo: THREE.BufferGeometry, plan: Plan) => {
    const { count, near = 5, far = 36, min = 0.6, max = 1.35, vary = 0.18, shadow = 0 } = plan;
    const CHUNKS = 4; // separate meshes, so scenery behind the camera is skipped
    for (let chunk = 0; chunk < CHUNKS; chunk++) {
      const n = Math.ceil(count / CHUNKS), mesh = new THREE.InstancedMesh(geo, plan.glow ? shining : painted, n);
      const shadows = shadow ? new THREE.InstancedMesh(disc, shade, n) : null;
      for (let i = 0; i < n; i++) {
        const s = biome * BIOME_LEN + ((chunk + r()) / CHUNKS) * BIOME_LEN, side = r() < 0.5 ? -1 : 1, room = reach(s, side);
        const out = near + Math.pow(r(), 1.3) * Math.max(0, Math.min(far, room + 4) - near);
        const d = side * (halfWidthAt(s) + out), p = worldAt(s, d), k = between(min, max) * Math.min(1, 0.45 + room / 30);
        o.position.set(p.x, floor(s, d) - 0.05, p.z);
        o.scale.set(k, k * between(0.85, 1.2), k);
        o.rotation.set(0, r() * 6.28, 0);
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
        mesh.setColorAt(i, tint.setScalar(between(1 - vary, 1 + vary)));
        if (shadows) {
          // Lay the shadow along the slope of the ground.
          const q = worldAt(s, d + 1);
          normal.set(q.x - p.x, floor(s, d + 1) - floor(s, d), q.z - p.z).cross(along.set(Math.sin(p.heading), 0, -Math.cos(p.heading))).normalize();
          if (normal.y < 0) normal.negate();
          flat.position.set(p.x, floor(s, d) + 0.08, p.z);
          flat.quaternion.setFromUnitVectors(up, normal);
          flat.scale.setScalar(k * shadow);
          flat.updateMatrix();
          shadows.setMatrixAt(i, flat.matrix);
        }
      }
      group.add(mesh);
      if (shadows) group.add(shadows);
    }
  };

  // City: windowed blocks in rows, street lamps, palms.
  for (const wall of ['#c9b59a', '#9aa6b8', '#d9cfc0', '#b8776a']) {
    const side = new THREE.MeshLambertMaterial({ map: facade(wall) }), roof = new THREE.MeshLambertMaterial({ color: 0x77767a });
    const block = new THREE.InstancedMesh(slab(1, 1, 1).translate(0, 0.5, 0), [side, side, roof, roof, side, side], 70);
    const tanks = new THREE.InstancedMesh(cyl(0.9, 0.9, 1.6, 12), new THREE.MeshLambertMaterial({ color: 0x25272b }), 70);
    for (let i = 0; i < 70; i++) {
      const s = r() * (BIOME_LEN - 20), dir = r() < 0.5 ? -1 : 1, w = between(5, 9), h = between(7, 22);
      const d = dir * (halfWidthAt(s) + between(9, 30)), p = worldAt(s, d);
      o.position.set(p.x, floor(s, d) - 0.2, p.z);
      o.scale.set(w, h, between(5, 9));
      o.rotation.set(0, -p.heading, 0);
      o.updateMatrix();
      block.setMatrixAt(i, o.matrix);
      o.position.y += h + 0.8;
      o.scale.setScalar(1);
      o.updateMatrix();
      tanks.setMatrixAt(i, o.matrix);
    }
    group.add(block, tanks);
  }
  const posts = new THREE.InstancedMesh(lamp(), painted, 190);
  for (let i = 0; i < 190; i++) {
    const s = i * 15 + 8, dir = i % 2 ? 1 : -1, d = dir * (halfWidthAt(s) + 1.6), p = worldAt(s, d);
    o.position.set(p.x, p.y - 0.1, p.z);
    o.scale.setScalar(1);
    o.rotation.set(0, -p.heading + (dir > 0 ? Math.PI : 0), 0); // arm over the road
    o.updateMatrix();
    posts.setMatrixAt(i, o.matrix);
  }
  group.add(posts);
  scatter(0, palm(), { count: 140, near: 5, far: 9, shadow: 0.9 });
  scatter(0, bush(0x55753f), { count: 200, near: 4.5, far: 8, min: 0.5, max: 0.9 });

  // Forest: two tree species, undergrowth and grass.
  scatter(1, pine(0x2a5a30), { count: 480, shadow: 1 });
  scatter(1, broadleaf(), { count: 260, shadow: 1.25 });
  scatter(1, bush(0x3c6b2c), { count: 420, near: 4.5, far: 20 });
  scatter(1, tuft(0x6a9a3c), { count: 1200, near: 1, far: 12, min: 0.6, max: 1.2 });
  scatter(1, boulder(0x6f7268), { count: 80, min: 0.3, max: 0.8 });

  // Desert: dunes, saguaro, sandstone, dry scrub.
  scatter(2, dune(), { count: 120, near: 12, far: 36, min: 0.8, max: 1.5, vary: 0.07 });
  scatter(2, cactus(), { count: 150, near: 5, shadow: 0.55 });
  scatter(2, boulder(0xa9744a), { count: 190, min: 0.4, max: 1.5, shadow: 1 });
  scatter(2, tuft(0xa8894a), { count: 800, near: 1, far: 18 });
  scatter(2, bush(0x8a8248), { count: 140, near: 5, min: 0.4, max: 0.8 });

  // Mountain: snow-tipped pines, granite, snow patches.
  scatter(3, pine(0x2f5348, 0xeef4ff), { count: 420, shadow: 1 });
  scatter(3, boulder(0x767079), { count: 340, near: 4.5, min: 0.4, max: 1.8, shadow: 1 });
  scatter(3, part(blob(1), 0xf4f8ff, 0, 0, 0, 0.15).scale(1.6, 0.18, 1.2), { count: 300, near: 2, far: 24, vary: 0.05 });
  scatter(3, tuft(0x8d8a6a), { count: 400, near: 1, far: 10 });

  // Alien base: glowing crystals and fungi among dark rock.
  scatter(4, crystal(0x4dffb0), { count: 180, glow: true, min: 0.5, max: 1.6 });
  scatter(4, crystal(0xb36bff), { count: 140, glow: true, min: 0.5, max: 1.3 });
  scatter(4, shroom(), { count: 160, glow: true });
  scatter(4, boulder(0x3a3058), { count: 260, near: 4.5, min: 0.5, max: 1.7 });
}

/** [zenith, horizon] per biome. The horizon colour doubles as fog. */
export const SKIES: [number, number][] = [[0x4f86c6, 0xcdd9e2], [0x5d9fc4, 0xc4ddc4], [0x5a7fc0, 0xf4bd86], [0x2f6fc4, 0xdbeaff], [0x03040f, 0x231b45]];
export const SUNSET: [number, number] = [0x3c2a6e, 0xf2a36b];
export const skyAt = (s: number) => SKIES[biomeIndex(Math.min(s, TRACK_LENGTH))];

/** One ring of peaks per biome. It travels with the camera, so a climbing road never puts a mountain overhead. */
function horizonRings() {
  const looks: [number, boolean, number][] = [[0x8d93a8, false, 0.35], [0x3f6a4a, false, 0.75], [0xb5704e, false, 0.6], [0x6c7488, true, 1.3], [0x2a2148, false, 1.1]];
  const o = new THREE.Object3D();
  return looks.map(([color, snow, tall]) => {
    const mesh = new THREE.InstancedMesh(ridge(color, snow), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), 22);
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2, dist = between(320, 370), k = between(0.7, 1.5);
      o.position.set(Math.cos(a) * dist, -45, Math.sin(a) * dist);
      o.scale.set(k * 1.3, k * tall, k * 1.3);
      o.rotation.set(0, r() * 6.28, 0);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    }
    mesh.visible = false;
    mesh.frustumCulled = false;
    return mesh;
  });
}

export class Sky {
  private rings = horizonRings();
  private uniforms = { top: { value: new THREE.Color(SUNSET[0]) }, horizon: { value: new THREE.Color(SUNSET[1]) }, sun: { value: 1 }, stars: { value: 0 } };
  readonly mesh = new THREE.Mesh(new THREE.SphereGeometry(500, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.uniforms,
    vertexShader: 'varying vec3 dir; void main(){ dir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform float sun; uniform float stars; varying vec3 dir;
      float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
        return mix(mix(hash(vec3(i,1.0)), hash(vec3(i+vec2(1,0),1.0)), f.x), mix(hash(vec3(i+vec2(0,1),1.0)), hash(vec3(i+vec2(1,1),1.0)), f.x), f.y); }
      void main(){
        float h = max(dir.y, 0.0);
        vec3 c = mix(horizon, top, pow(h, 0.55));
        float d = max(dot(dir, normalize(vec3(0.35, 0.22, -0.9))), 0.0);
        c += vec3(1.0, 0.85, 0.55) * (pow(d, 900.0) + 0.25 * pow(d, 12.0)) * sun;
        vec2 uv = dir.xz / (dir.y + 0.18);
        float cloud = smoothstep(0.46, 0.8, noise(uv * 2.0) * 0.52 + noise(uv * 4.3) * 0.26 + noise(uv * 9.1) * 0.14 + noise(uv * 19.0) * 0.08) * smoothstep(0.03, 0.2, h);
        c = mix(c, mix(horizon, vec3(1.0), 0.7), cloud * 0.75 * sun);
        c += step(0.997, hash(floor(dir * 220.0))) * stars * smoothstep(0.05, 0.3, h);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));

  constructor() {
    this.mesh.renderOrder = -1;
    this.mesh.add(...this.rings);
  }

  /** Eases toward the given colours and keeps the dome centred on the camera. */
  update(camera: THREE.Vector3, [top, horizon]: [number, number], dt: number, night: boolean, s: number) {
    this.rings.forEach((ring, i) => (ring.visible = !night && i === biomeIndex(s)));
    const k = Math.min(1, dt * 1.5), u = this.uniforms;
    u.top.value.lerp(new THREE.Color(night ? 0x020205 : top), k);
    u.horizon.value.lerp(new THREE.Color(night ? 0x07060d : horizon), k);
    const starry = night || top === SKIES[4][0];
    u.sun.value += ((starry ? 0 : 1) - u.sun.value) * k;
    u.stars.value += ((starry ? 1 : 0) - u.stars.value) * k;
    this.mesh.position.copy(camera);
    return u.horizon.value;
  }
}
