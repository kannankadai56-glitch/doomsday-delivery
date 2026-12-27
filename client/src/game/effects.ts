/** Fixed-size particle pool and tiny synthesised sounds. Nothing is allocated mid-race. */
import * as THREE from 'three';

interface P { life: number; max: number; vel: THREE.Vector3; grow: number; mesh: THREE.Mesh }

export class Particles {
  readonly group = new THREE.Group();
  private items: P[] = [];
  private next = 0;

  constructor(size = 160) {
    const geo = new THREE.IcosahedronGeometry(1, 0);
    for (let i = 0; i < size; i++) {
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }));
      mesh.visible = false;
      this.group.add(mesh);
      this.items.push({ life: 0, max: 1, vel: new THREE.Vector3(), grow: 0, mesh });
    }
  }

  emit(at: THREE.Vector3, color: number, scale: number, life: number, vx = 0, vy = 1, vz = 0, grow = 1) {
    const p = this.items[this.next = (this.next + 1) % this.items.length];
    p.life = p.max = life;
    p.grow = grow;
    p.vel.set(vx, vy, vz);
    p.mesh.position.copy(at);
    p.mesh.scale.setScalar(scale);
    p.mesh.visible = true;
    (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(color);
  }

  mushroom(at: THREE.Vector3) {
    const v = new THREE.Vector3();
    for (let i = 0; i < 24; i++) this.emit(v.copy(at).setY(at.y + i * 0.27), i % 2 ? 0x8a6f66 : 0xff8a2a, 1.2, 3.4, 0, 1.6, 0, 0.6);
    for (let i = 0; i < 46; i++) {
      const a = i * 2.4, r = 1 + (i % 5);
      this.emit(v.set(at.x + Math.cos(a) * r, at.y + 6.5 + (i % 3), at.z + Math.sin(a) * r),
        [0xffd34a, 0xff7a1f, 0xd9452b, 0x6f5a58][i % 4], 1.4, 3.4, Math.cos(a) * 1.4, 0.8, Math.sin(a) * 1.4, 0.4);
    }
  }

  update(dt: number) {
    for (const p of this.items) {
      if (p.life <= 0) continue;
      p.life -= dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.scale.addScalar(p.grow * dt);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, p.life / p.max) * 0.85;
      if (p.life <= 0) p.mesh.visible = false;
    }
  }
}

/** Synthesised sound: no audio files to download or license. */
export class Sfx {
  private ctx?: AudioContext;
  private out?: DynamicsCompressorNode;
  private noise?: AudioBuffer;
  private motor?: { truck: AudioBufferSourceNode; vol: GainNode; squeal: GainNode };

  unlock() {
    if (!this.ctx) {
      const c = (this.ctx = new AudioContext());
      this.out = c.createDynamicsCompressor();
      this.out.connect(c.destination);
      this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    void this.ctx.resume();
  }

  /** Two hollow thumps for the forest drummer. */
  drum() {
    if (!this.ctx) return;
    for (const delay of [0, 0.18]) {
      const o = this.ctx.createOscillator(), at = this.ctx.currentTime + delay;
      o.frequency.setValueAtTime(150, at);
      o.frequency.exponentialRampToValueAtTime(60, at + 0.15);
      o.connect(this.env(0.5, 0.18, delay)).connect(this.out!);
      o.start(at);
      o.stop(at + 0.2);
    }
  }

  private env(gain: number, secs: number, delay = 0) {
    const g = this.ctx!.createGain(), at = this.ctx!.currentTime + delay;
    g.gain.setValueAtTime(gain, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + secs);
    g.connect(this.out!);
    return g;
  }
  private tone(freq: number, secs: number, gain: number, type: OscillatorType = 'sine', to = freq, delay = 0) {
    const c = this.ctx;
    if (!c) return;
    const o = c.createOscillator(), at = c.currentTime + delay;
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    o.frequency.exponentialRampToValueAtTime(to, at + secs);
    o.connect(this.env(gain, secs, delay));
    o.start(at);
    o.stop(at + secs);
  }
  private hiss(kind: BiquadFilterType, freq: number, secs: number, gain: number, to = freq) {
    const c = this.ctx;
    if (!c) return;
    const src = c.createBufferSource(), f = c.createBiquadFilter();
    src.buffer = this.noise!;
    f.type = kind;
    f.frequency.setValueAtTime(freq, c.currentTime);
    f.frequency.exponentialRampToValueAtTime(to, c.currentTime + secs);
    src.connect(f).connect(this.env(gain, secs));
    src.start();
    src.stop(c.currentTime + secs);
  }

  geiger() { this.hiss('highpass', 3000, 0.012, 0.15); }
  /** Metal crunch: a noise smack, ringing panels and a low thump. */
  thud() {
    this.hiss('lowpass', 2500, 0.3, 0.5, 200);
    for (const hz of [217, 343, 521, 887]) this.tone(hz, 0.25, 0.05, 'square', hz * 0.94);
    this.tone(90, 0.3, 0.4, 'sine', 35);
  }
  boom() {
    this.hiss('lowpass', 4000, 2.8, 0.9, 50);
    this.tone(70, 2.2, 0.6, 'sine', 20);
    this.tone(160, 0.5, 0.5, 'sawtooth', 30);
    for (let i = 0; i < 18; i++) this.tone(150 + Math.random() * 500, 0.08, 0.08, 'square', 60, 0.2 + Math.random() * 1.6); // debris
  }
  win() { [523, 659, 784, 1047].forEach((hz, i) => this.tone(hz, 0.5, 0.12, 'triangle', hz, i * 0.14)); }
  pickup() { this.tone(880, 0.1, 0.12); this.tone(1320, 0.18, 0.12, 'sine', 1320, 0.09); }
  coin() { [988, 1319, 1760].forEach((hz, i) => this.tone(hz, 0.22, 0.14, 'triangle', hz, i * 0.07)); }
  cluck() { [0, 0.12, 0.24].forEach((d) => this.tone(900, 0.09, 0.08, 'sawtooth', 400, d)); }
  whoosh() { this.hiss('bandpass', 300, 0.45, 0.6, 2500); }

  /** Call every frame. speed is 0..1, or below 0 to switch off. */
  engine(speed: number, gas: boolean, braking: boolean) {
    const c = this.ctx;
    if (!c) return;
    if (!this.motor) {
      const truck = c.createBufferSource(), vol = c.createGain();
      const src = c.createBufferSource(), band = c.createBiquadFilter(), squeal = c.createGain();
      vol.gain.value = squeal.gain.value = 0;
      truck.loop = true;
      truck.connect(vol).connect(this.out!);
      src.buffer = this.noise!;
      src.loop = true;
      band.frequency.value = 2600;
      band.type = 'bandpass';
      band.Q.value = 18;
      src.connect(band).connect(squeal).connect(this.out!);
      src.start();
      this.motor = { truck, vol, squeal };
      // A recorded diesel lorry, cut into a seamless loop.
      fetch(`${import.meta.env.BASE_URL}sounds/truck-idle.wav`)
        .then((r) => r.arrayBuffer())
        .then((data) => c.decodeAudioData(data))
        .then((buffer) => { truck.buffer = buffer; truck.start(); })
        .catch((e) => console.warn('truck sound failed to load', e));
    }
    const m = this.motor, on = speed >= 0, now = c.currentTime;
    // Three gears: revs climb, drop at each change, then climb again.
    const revs = on ? Math.min(1, speed) * 3 % 1 * 0.6 + speed * 0.4 : 0;
    // Idle plays the recording as it is; revving speeds it up, which raises the pitch.
    m.truck.playbackRate.setTargetAtTime(1 + revs * 0.9 + (gas ? 0.15 : 0), now, 0.12);
    m.vol.gain.setTargetAtTime(on ? (gas ? 0.9 : 0.6) : 0, now, 0.1);
    m.squeal.gain.setTargetAtTime(braking && speed > 0.25 ? 0.5 : 0, now, 0.05);
  }
}
