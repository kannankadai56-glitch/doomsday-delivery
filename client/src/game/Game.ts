/** Render loop: local simulation in single player; prediction plus 100 ms interpolation online. */
import * as THREE from 'three';
import { HAZARDS, hazardD, worldAt } from '../../../shared/track';
import { scanPhase } from '../../../shared/challenges';
import { ChennaiTrafficManager } from './ChennaiTrafficManager';
import { biomeAt } from '../../../shared/biomes';
import { FINISH_S, createTruck, stepTruck } from '../../../shared/TruckPhysics';
import { NET_HZ, type Input, type TruckState } from '../../../shared/types';
import { Particles, Sfx } from './effects';
import { SUNSET, Sky, skyAt } from './scenery';
import { DRUMMER_S, TrackBuilder } from './TrackBuilder';
import { SEAT, buildTruck, type TruckView } from './truckMesh';
import { DEFAULT_LOOK, sanitizeLook, type DriverLook } from '../data/CharacterCatalog';
import type { Net } from './net';

export interface HudState {
  speed: number; integrity: number; mic: number; braking: boolean; progress: number; zone: string;
  time: number; countdown: number; warning: boolean; exploded: boolean; delivered: boolean; diff: number; cool: number; coins: number; closeCall: boolean; scan: string; honkCool: number;
  others: { name: string; progress: number; integrity: number; mic: number; braking: boolean }[];
}
export interface Controls { left: boolean; right: boolean; gas: boolean; brake: boolean; clampUntil: number; prankUntil: number; tilt: number; tiltOn: boolean }

const REMOTE_COLORS = [0x2f7fd6, 0xd65ca8, 0x37c871, 0xf2b81d];
const lerp = THREE.MathUtils.lerp;

export class Game {
  readonly controls: Controls = { left: false, right: false, gas: false, brake: false, clampUntil: 0, prankUntil: 0, tilt: 0, tiltOn: false };
  onHud: (h: HudState) => void = () => {};
  onFinish: (time: number, integrity: number) => void = () => {};

  onSay: (line: string) => void = () => {};
  onNearMiss: (count: number) => void = () => {};
  look: DriverLook = DEFAULT_LOOK;
  paint = 0xc8442c; // truck colour shown on the opening screen
  camMode = 0;      // 0 chase, 1 side, 2 front
  private talk = { biome: '', hits: -1, last: 0, idle: 0, drummer: false, beat: 0 };

  say(lines: string | string[], force = false) {
    const now = performance.now();
    if (!force && now - this.talk.last < 7000) return; // chatter, not nagging
    this.talk.last = now;
    this.onSay(Array.isArray(lines) ? lines[Math.floor(Math.random() * lines.length)] : lines);
  }

  private chatter(dt: number) {
    const t = this.me, k = this.talk, biome = biomeAt(t.s);
    if (biome.name !== k.biome) { k.biome = biome.name; this.say(biome.line, true); }
    if (this.clock > 0 && this.clock < 1) this.say(['Vandi edu da! Bomb waiting-u!', 'Pillayaar suzhi pottu start pannu!']);
    if (t.integrity < 30 && t.boom <= 0 && !t.finished) this.say(['Bomb: Enakku oru maadhiri varudhu...', 'Nilamai romba mosam. Kula deivatha koopdu!']);
    else if (t.braking && t.v > 8) this.say(['Sudden brake-aa? Idli sambar ellaam mela varudhu!', 'Nillu nillu nillu... appaada!']);
    const near = t.s > DRUMMER_S - 70 && t.s < DRUMMER_S + 15;
    if (near && !k.drummer) this.say(['Drummer Thatha: Dum dum! Ezhundhiru! Saapdu!', 'Drummer Thatha: Dum dum dum! Yaarum thoonga koodadhu!'], true);
    k.drummer = near;
    k.beat -= dt;
    if (near && k.beat <= 0) { this.sfx.drum(); k.beat = 0.55; }
    const id = t.hit[t.hit.length - 1] ?? -1;
    const got = id !== k.hits && id >= 0 && Math.abs(HAZARDS[id].s - t.s) < 12 ? HAZARDS[id].type : '';
    k.hits = id;
    k.idle = Math.abs(t.v) < 0.5 && this.clock > 0 ? k.idle + dt : 0;
    if (got === 'donut') this.sfx.pickup();
    if (got === 'chicken') this.sfx.cluck();
    if (got === 'donut') this.say(['Donut-u! +15. Vera level taste!', 'Sweet edu, kondaadu!', 'Diet naalaikku. Donut innaikku!', 'Free-ya kedacha bomb-um saapduven!'], true);
    else if (got === 'chicken') this.say(['Kozhi: Kokkarako! Case podren paaru!', 'Kozhi safe. Biryani cancel.', 'Kozhi: En life-la nee yaaru da comedy piece?', 'Kozhi: Road cross panna kooda permission venuma?'], true);
    else if (t.boom > 0) this.say(['Sonnen la? Ketiya? Ippo paaru, dumeel!', 'Mudinjadhu... elaam mudinjadhu. Tea kadaikku polaam.', 'Boom-u! Insurance-um illa, assurance-um illa!', 'Idhukku dhaan amma sonnaanga, engineering padi-nu.']);
    else if (t.finished) this.say(['Delivery over! Five star podunga makkale!', 'Jeichitom maara! Aana salary eppo?', 'Alien sir, COD dhaan. Chillarai irukka?'], true);
    else if (t.invuln > 0.3 && t.lastHit) this.say(['Aiyo amma! Enakkum valikkum da!', 'License yaaru da kuduthadhu unakku?', 'Enna adi... body full-a adhirudhu!', 'Road-a paaru da, reels-a apram paakalaam!', 'Ippadi otna bomb-ey resignation kuduthudum!', 'Lorry enna un maama veetu sothaa?']);
    else if (t.v > 17) this.say(['Dei porumaiya po da, flight-a ottura?', 'Speed-u mass, aana wire-u loose aagudhu!', 'Brake-nu onnu irukku, theriyuma thambi?', 'Ivlo vegam salary-kku kooda varaadhu!']);
    else if (k.idle > 5) { k.idle = 0; this.say(['Thoongitiya bro? Gas right side-la iruku.', 'Ippadiye ninna, pongal-ku dhaan delivery!', 'Enna yosanai? Vaazhkaiya pathiya?', 'Bomb-ey kottaavi vidudhu, kelambu!']); }
  }

  readonly traffic = new ChennaiTrafficManager();
  private close = { near: 0, until: 0 };
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(62, 1, 0.5, 900);
  private track = new TrackBuilder();
  private sky = new Sky();
  private particles = new Particles();
  private sfx = new Sfx();
  private views = new Map<string, TruckView>();
  private links: THREE.InstancedMesh;
  private me: TruckState = createTruck();
  private mode: 'idle' | 'solo' | 'online' = 'idle';
  private clock = 0;
  private raf = 0;
  private last = performance.now();
  private timers = { send: 0, hud: 0, geiger: 0, smoke: 0 };
  private seen = { hit: 0, boom: false, done: false };
  private doneAt = 0;
  private color = 0xc8442c;
  private camReady = false;

  constructor(private canvas: HTMLCanvasElement, private net: Net) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); // fill rate is the mobile bottleneck
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; // film-like highlights and contrast
    this.renderer.toneMappingExposure = 1.15;
    this.scene.background = new THREE.Color(0xf2a36b);
    this.scene.fog = new THREE.Fog(0xf2a36b, 110, 420);
    const sun = new THREE.DirectionalLight(0xfff0d0, 2.8);
    sun.position.set(30, 60, 20);
    this.links = new THREE.InstancedMesh(new THREE.TorusGeometry(0.36, 0.12, 4, 8),
      new THREE.MeshBasicMaterial({ color: 0x6dffd0 }), 3 * 16);
    this.links.frustumCulled = false;
    this.links.count = 0;
    this.scene.add(new THREE.HemisphereLight(0xd6e6ff, 0x5a4a38, 1.7), sun, this.sky.mesh, this.track.group, this.particles.group, this.links, this.traffic.group);
    addEventListener('resize', this.resize);
    this.resize();
    this.raf = requestAnimationFrame(this.frame);
  }

  private resize = () => {
    this.renderer.setSize(this.canvas.clientWidth, this.canvas.clientHeight, false);
    this.camera.aspect = this.canvas.clientWidth / Math.max(1, this.canvas.clientHeight);
    this.camera.fov = this.baseFov();
    this.camera.updateProjectionMatrix();
  };

  private baseFov() { return this.camera.aspect < 1.3 ? 76 : 62; } // narrow laptop windows still see the road edges

  private zoom(fov: number, dt: number) {
    const next = lerp(this.camera.fov, fov, Math.min(1, dt * 3));
    if (Math.abs(next - this.camera.fov) < 0.01) return;
    this.camera.fov = next;
    this.camera.updateProjectionMatrix();
  }

  start(mode: 'solo' | 'online', color: number, diff = 1) {
    this.clearTrucks();
    this.sfx.unlock();
    this.mode = mode;
    this.color = color;
    this.me = createTruck(0, 1, false, diff);
    this.me.seed = Math.floor(Math.random() * 1e9);
    this.close = { near: 0, until: 0 };
    this.clock = -3;
    this.seen = { hit: 0, boom: false, done: false };
    this.doneAt = 0;
    this.camReady = false;
    this.net.snaps = [];
  }

  stop() {
    this.mode = 'idle';
    this.clearTrucks();
    this.me = createTruck();
    this.camReady = false;
  }

  private clearTrucks() {
    for (const [id, v] of this.views) this.drop(id, v);
    this.links.count = 0;
  }

  private view(id: string, color: number, look: DriverLook) {
    let v = this.views.get(id);
    if (v && v.lookKey !== JSON.stringify(look)) { this.drop(id, v); v = undefined; }
    if (!v) {
      v = buildTruck(color, look);
      this.views.set(id, v);
      this.scene.add(v.root);
    }
    return v;
  }

  private drop(id: string, v: TruckView) {
    this.scene.remove(v.root);
    v.dispose();
    this.views.delete(id);
  }

  private input(now: number): Input {
    const c = this.controls;
    const steer = c.left || c.right ? Number(c.right) - Number(c.left) : c.tiltOn ? c.tilt : 0;
    return { steer, throttle: c.gas ? 0.75 : 0, brake: c.brake, clamp: now < c.clampUntil, prank: now < c.prankUntil, mic: 0 };
  }

  private frame = (ms: number) => {
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, Math.max(0, (ms - this.last) / 1000));
    this.last = ms;
    const now = performance.now() / 1000;
    const input = this.input(now);
    const shown: { id: string; t: TruckState; steer: number; color: number }[] = [];
    const others: HudState['others'] = [];

    if (this.mode === 'solo') {
      this.clock += dt;
      if (this.clock > 0) for (let left = dt; left > 0; left -= 1 / 60) stepTruck(this.me, input, Math.min(left, 1 / 60), this.clock);
      shown.push({ id: 'me', t: this.me, steer: input.steer, color: this.color });
    } else if (this.mode === 'online') {
      this.online(dt, now, input, shown, others);
    } else {
      this.clock += dt;
      shown.push({ id: 'me', t: this.me, steer: 0, color: this.paint });
    }

    const struck = new Set(this.me.hit);
    this.track.update(this.me.s, Math.max(0, this.clock), struck, this.me.diff);
    for (const s of shown) {
      const mine = s.id === 'me' || s.id === this.net.id;
      const look = mine || this.mode !== 'online' ? this.look : sanitizeLook(this.net.room?.players.find((p) => p.id === s.id)?.look);
      this.drawTruck(s.id, s.t, s.steer, s.color, look, mine, dt);
    }
    for (const [id, v] of this.views) if (!shown.some((s) => s.id === id)) this.drop(id, v);
    this.drawChain(shown.map((s) => s.id));
    this.feedback(dt);
    this.sfx.engine(this.mode === 'idle' || this.me.finished || this.me.boom > 0 ? -1 : Math.abs(this.me.v) / 22, this.controls.gas, this.controls.brake);
    this.traffic.update(this.me, Math.max(0, this.clock), this.particles);
    if (this.me.near > this.close.near) { if (this.mode !== 'idle') this.onNearMiss(this.me.near - this.close.near); this.close = { near: this.me.near, until: ms + 1200 }; this.sfx.whoosh(); if (this.mode !== 'idle') this.say(['Just miss-u! Uyir poi uyir vandhuchu!', 'Auto anna style-u! Semma cut-u!', 'Nool izhai-la escape da saami!']); }
    if (this.mode !== 'idle') this.chatter(dt);
    const fog = this.scene.fog as THREE.Fog, dark = this.me.chal === 3;
    const horizon = this.sky.update(this.camera.position, this.mode === 'idle' ? SUNSET : skyAt(this.me.s), dt, dark, this.me.s);
    fog.near = dark ? 12 : 90;
    fog.far = dark ? 55 : 430;
    fog.color.copy(horizon);
    (this.scene.background as THREE.Color).copy(horizon);
    this.moveCamera(dt);
    this.particles.update(this.me.boom > 0 ? dt * 0.4 : dt); // slow-motion mushroom cloud
    this.renderer.render(this.scene, this.camera);

    this.timers.hud += dt;
    if (this.mode !== 'idle' && this.timers.hud > 0.08) {
      this.timers.hud = 0;
      const warning = HAZARDS.some((h) => h.type === 'boulder' && h.s > this.me.s + 4 && h.s < this.me.s + 60);
      this.onHud({
        speed: Math.round(Math.abs(this.me.v) * 3.6), integrity: this.me.integrity, mic: 0, coins: this.me.near * 50, closeCall: ms < this.close.until, scan: this.me.chal === 1 ? scanPhase(this.clock) : '', honkCool: Math.ceil(this.me.prankCool), diff: this.me.diff, cool: Math.ceil(this.me.cool),
        braking: this.me.braking, progress: this.me.s / FINISH_S, zone: biomeAt(this.me.s).name,
        time: this.me.time, countdown: Math.ceil(-this.clock), warning, exploded: this.me.boom > 0,
        delivered: this.me.finished, others,
      });
    }
  };

  private online(dt: number, now: number, input: Input, shown: { id: string; t: TruckState; steer: number; color: number }[], others: HudState['others']) {
    this.timers.send += dt;
    if (this.timers.send >= 1 / NET_HZ) {
      this.timers.send = 0;
      this.net.socket?.volatile.emit('input', input);
    }
    const snaps = this.net.snaps, latest = snaps.at(-1);
    if (!latest) return;
    this.clock = latest.snap.t + (now - latest.at);
    const mine = latest.snap.trucks.find((t) => t.id === this.net.id);
    if (mine) {
      // Predict our own truck, then ease toward where the server says it is heading.
      if (this.clock > 0) stepTruck(this.me, input, dt, this.clock);
      const ahead = Math.min(0.2, now - latest.at);
      const teleport = Math.abs(mine.s - this.me.s) > 8 || (mine.boom > 0) !== (this.me.boom > 0);
      const k = teleport ? 1 : Math.min(1, dt * 8);
      this.me.s = lerp(this.me.s, mine.s + mine.v * ahead, k);
      this.me.d = lerp(this.me.d, mine.d + mine.lv * ahead, k);
      this.me.v = lerp(this.me.v, mine.v, k);
      this.me.lv = lerp(this.me.lv, mine.lv, k);
      const { integrity, boom, finished, time, checkpoint, hit, lastHit, explosions, diff, clamp, cool, chal, prankCool, seed, near } = mine;
      Object.assign(this.me, { integrity, boom, finished, time, checkpoint, hit, lastHit, explosions, diff, clamp, cool, chal, prankCool, seed, near });
    }
    // Everyone else is drawn 100 ms in the past, between two snapshots.
    const when = now - 0.1;
    let i = snaps.length - 1;
    while (i > 0 && snaps[i].at > when) i--;
    const a = snaps[i], b = snaps[Math.min(i + 1, snaps.length - 1)];
    const f = b.at > a.at ? THREE.MathUtils.clamp((when - a.at) / (b.at - a.at), 0, 1) : 0;
    this.net.room?.players.forEach((p) => {
      if (p.id === this.net.id) { shown.push({ id: p.id, t: this.me, steer: input.steer, color: this.color }); return; }
      const x = a.snap.trucks.find((t) => t.id === p.id), y = b.snap.trucks.find((t) => t.id === p.id);
      if (!x || !y) return;
      const jumped = Math.abs(y.s - x.s) > 8;
      const t: TruckState = { ...y };
      for (const key of ['s', 'd', 'v', 'lv', 'roll', 'pitch'] as const) t[key] = jumped ? y[key] : lerp(x[key], y[key], f);
      shown.push({ id: p.id, t, steer: y.steer, color: REMOTE_COLORS[p.slot] });
      others.push({ name: p.name, progress: t.s / FINISH_S, integrity: t.integrity, mic: y.mic, braking: t.braking });
    });
  }

  private drawTruck(id: string, t: TruckState, steer: number, color: number, look: DriverLook, mine: boolean, dt: number) {
    const view = this.view(id, color, look), p = worldAt(t.s, t.d), ahead = worldAt(t.s + 3, t.d);
    view.root.position.set(p.x, p.y, p.z);
    view.root.rotation.set(Math.atan2(ahead.y - p.y, 3), -p.heading - Math.atan2(t.lv, Math.max(6, Math.abs(t.v))) - steer * 0.05, 0, 'YXZ');
    view.bomb.rotation.set(t.pitch * 0.5, 0, t.roll * 0.7);
    for (const w of view.wheels) w.rotation.x -= (t.v / 0.55) * dt;
    for (const w of view.front) w.rotation.y = -steer * 0.4;
    const time = performance.now() / 1000, driver = view.driver;
    const celebrating = t.finished, idle = this.mode === 'idle';
    view.beam.visible = celebrating;
    // Body language: lean out of turns, dip under braking, rattle with speed.
    const moving = !(celebrating || idle), pace = Math.min(1, Math.abs(t.v) / 22), ease = Math.min(1, dt * 6);
    view.body.rotation.z = lerp(view.body.rotation.z, moving ? steer * pace * 0.045 : 0, ease);
    view.body.rotation.x = lerp(view.body.rotation.x, moving && t.braking && pace > 0.05 ? -0.025 : 0, ease);
    view.body.position.y = moving ? Math.sin(time * 31) * 0.014 * pace : idle ? Math.sin(time * 38) * 0.005 : 0;
    view.brakeLamp.emissive.setHex(moving && t.braking ? 0xff2020 : 0x551111);
    const night = t.chal === 3;
    view.headBeam.visible = night;
    view.headLamp.emissive.setHex(night ? 0xfff0a0 : 0x776a30);
    // Exhaust from the stack, dust off the back wheels.
    view.puff -= dt;
    if (view.puff <= 0 && t.boom <= 0 && !celebrating) {
      view.puff = idle ? 0.45 : 0.16;
      view.root.updateMatrixWorld();
      this.particles.emit(view.root.localToWorld(new THREE.Vector3(-1.05, 3.25, -0.82)), 0x77727c, 0.12, 0.7, 0, 1.4, 0, 0.5);
      if (!idle && pace > 0.5)
        for (const x of [-1.25, 1.25]) this.particles.emit(view.root.localToWorld(new THREE.Vector3(x, 0.2, 2.8)), 0xcdb48a, 0.18, 0.5, 0, 0.8, 0, 1.4);
    }
    if (celebrating || idle) {
      driver.setPose('stand');
      driver.root.position.set(idle ? 2.3 : 3, celebrating ? 0.7 + Math.sin(time * 2) * 0.2 : 0, idle ? -1.6 : 0);
      driver.root.rotation.y = idle ? -1.1 : Math.PI; // toward the camera
      driver.update({ time, emote: celebrating || time % 7 < 3 ? look.emoteId : null });
    } else {
      driver.setPose('seated');
      driver.root.position.copy(SEAT);
      driver.root.rotation.y = 0;
      driver.update({ time, steer, brake: t.braking, bump: Math.min(1, t.invuln > 0.1 && t.lastHit ? t.invuln : 0), integrity: t.integrity });
    }
    const flash = t.integrity < 30 && Math.floor(performance.now() / 160) % 2 === 0;
    view.glow.emissive.setHex(t.integrity > 60 ? 0x33ff66 : t.integrity > 30 ? 0xffaa00 : 0xff1111);
    view.glow.emissiveIntensity = flash ? 1.6 : 0.6;
    view.bomb.visible = !(t.finished && mine && performance.now() / 1000 - this.doneAt > 3) && t.boom <= 0;
    if (t.finished) view.bomb.position.y = Math.min(9, view.bomb.position.y + dt * 3.5); // beamed up
    else view.bomb.position.y = 1.2;
    if (t.integrity < 30 && t.boom <= 0 && this.timers.smoke <= 0)
      this.particles.emit(view.bomb.getWorldPosition(new THREE.Vector3()).setY(p.y + 3), 0xf4f4f4, 0.3, 0.8, 0, 2.5, 0, 1.2);
  }

  private drawChain(ids: string[]) {
    let n = 0;
    if (this.mode === 'online' && this.net.room?.mode === 'coop') {
      const o = new THREE.Object3D();
      for (let i = 0; i + 1 < ids.length; i++) {
        const a = this.views.get(ids[i])!.root.position, b = this.views.get(ids[i + 1])!.root.position;
        for (let j = 0; j < 16; j++) {
          const f = (j + 0.5) / 16;
          o.position.lerpVectors(a, b, f);
          o.position.y += 2.2 - Math.sin(f * Math.PI) * 0.7;
          o.lookAt(b.x, o.position.y, b.z);
          o.rotateY(Math.PI / 2);
          o.rotateX(j % 2 ? Math.PI / 2 : 0);
          o.updateMatrix();
          this.links.setMatrixAt(n++, o.matrix);
        }
      }
    }
    this.links.count = n;
    this.links.instanceMatrix.needsUpdate = true;
  }

  private feedback(dt: number) {
    if (this.mode === 'idle') return;
    const t = this.me, pos = this.views.values().next().value ? this.camera.position : undefined;
    const at = new THREE.Vector3().copy(worldAt(t.s, t.d));
    this.timers.smoke = this.timers.smoke <= 0 ? 0.12 : this.timers.smoke - dt;
    if (t.lastHit !== this.seen.hit) {
      this.seen.hit = t.lastHit;
      this.sfx.thud();
      navigator.vibrate?.(60);
      for (let i = 0; i < 8; i++) this.particles.emit(at, 0xcdb48a, 0.4, 0.7, Math.cos(i) * 4, 2, Math.sin(i) * 4);
    }
    const boom = t.boom > 0;
    if (boom && !this.seen.boom) { this.particles.mushroom(at); this.sfx.boom(); navigator.vibrate?.(500); }
    this.seen.boom = boom;
    if (t.finished && !this.seen.done) {
      this.seen.done = true;
      this.doneAt = performance.now() / 1000;
      this.sfx.win();
      this.onFinish(t.time, t.integrity);
    }
    this.timers.geiger -= dt;
    if (t.integrity < 60 && !t.finished && this.timers.geiger <= 0) {
      this.sfx.geiger();
      this.timers.geiger = 0.03 + Math.random() * (t.integrity / 140);
    }
    // Dust trail ahead of each incoming boulder is the telegraph.
    if (pos && this.timers.smoke <= 0)
      for (const h of HAZARDS) {
        if (h.type !== 'boulder' || h.s < t.s || h.s > t.s + 80) continue;
        const b = worldAt(h.s, hazardD(h, Math.max(0, this.clock)));
        this.particles.emit(new THREE.Vector3(b.x, b.y + 0.5, b.z), 0xd8c2a0, 0.8, 0.9, 0, 1.5, 0, 1.5);
      }
  }

  private moveCamera(dt: number) {
    const t = this.me, w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    // The opening and results panels sit on the right, so frame the subject in the space left of them.
    const docked = (this.mode === 'idle' || t.finished) && w > 640;
    if (docked) this.camera.setViewOffset(w, h, Math.min(460, w * 0.52) / 2, 0, w, h);
    else if (this.camera.view?.enabled) this.camera.clearViewOffset();
    if (this.mode === 'idle' || t.finished) {
      const at = worldAt(t.s, t.d), time = performance.now() / 1000;
      const front = -at.heading + Math.PI; // yaw that looks at the truck's nose
      const a = front + (this.mode === 'idle' ? -0.75 + Math.sin(time * 0.18) * 0.7 : Math.sin(time * 0.3) * 0.8);
      const side = this.mode === 'idle' ? 1 : 3, r = this.mode === 'idle' ? 9 : 7.5;
      const cx = at.x + Math.cos(at.heading) * side, cz = at.z + Math.sin(at.heading) * side;
      this.camera.position.set(cx + Math.sin(a) * r, at.y + 3.4, cz + Math.cos(a) * r);
      this.camera.lookAt(cx, at.y + (this.mode === 'idle' ? 1.7 : 2.4), cz);
      this.zoom(this.baseFov(), dt);
      this.camReady = false;
      return;
    }
    if (this.camMode) {
      const side = this.camMode === 1;
      const eye = worldAt(t.s + (side ? 1.5 : 11), t.d + (side ? 8 : 2.5)), aim = worldAt(t.s + 1, t.d);
      this.camera.position.set(eye.x, eye.y + (side ? 3 : 4), eye.z);
      this.camera.lookAt(aim.x, aim.y + 2, aim.z);
      this.zoom(this.baseFov(), dt);
      this.camReady = false;
      return;
    }
    const back = worldAt(Math.max(-40, t.s - 12), t.d * 0.6), look = worldAt(t.s + 9, t.d * 0.4);
    const want = new THREE.Vector3(back.x, back.y + 7, back.z);
    if (!this.camReady) { this.camera.position.copy(want); this.camReady = true; }
    this.camera.position.lerp(want, Math.min(1, dt * 6));
    const shake = Math.max(0, t.invuln - 0.1) * (t.lastHit ? 0.5 : 0);
    this.camera.position.x += (Math.random() - 0.5) * shake;
    this.camera.position.y += (Math.random() - 0.5) * shake;
    this.camera.lookAt(look.x, look.y + 1.5, look.z);
    // The view widens as you speed up.
    this.zoom(this.baseFov() + Math.min(1, Math.abs(t.v) / 22) * 8, dt);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    removeEventListener('resize', this.resize);
    this.renderer.dispose();
  }
}


