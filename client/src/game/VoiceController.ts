/**
 * One microphone stream drives both controls: loudness sets speed, an offline recogniser hears "STOP".
 * Android allows only one active capture reliably, so no second (native) recogniser is opened.
 */
import { BrakeLatch } from './BrakeLatch';

export type StopEngine = 'offline' | 'browser' | 'button';
export type MicStatus = 'idle' | 'calibrating' | 'live' | 'denied';

const MODEL_URL = 'models/vosk-model-small-en-us.tar.gz';
const WORKLET = `registerProcessor('tap', class extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(1024); this.n = 0; }
  process(inputs) {
    const ch = inputs[0][0];
    if (ch) for (let i = 0; i < ch.length; i++) {
      this.buf[this.n++] = ch[i];
      if (this.n === this.buf.length) { this.port.postMessage(this.buf.slice()); this.n = 0; }
    }
    return true;
  }
});`;

export class VoiceController {
  status: MicStatus = 'idle';
  engine: StopEngine = 'button';
  level = 0;        // smoothed meter, 0..1
  sensitivity = 1;  // 0.5 (needs a loud voice) .. 2 (very twitchy)
  readonly brake = new BrakeLatch();

  private ctx?: AudioContext;
  private stream?: MediaStream;
  private raw = 0;
  private floorDb = -55;
  private calibration: number[] | null = null;
  private cleanup: (() => void)[] = [];

  async start(): Promise<void> {
    if (this.status === 'live') return this.calibrate();
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        // Gain control and noise suppression would flatten the very loudness we measure.
        audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false },
      });
      this.ctx = new AudioContext();
      await this.ctx.resume();
    } catch (err) {
      console.warn('Microphone unavailable', err);
      this.status = 'denied';
      return;
    }
    const source = this.ctx.createMediaStreamSource(this.stream);
    let feed: ((chunk: Float32Array) => void) | undefined;
    await this.listen(this.ctx, source, (chunk) => {
      let sum = 0;
      for (const x of chunk) sum += x * x;
      this.raw = Math.sqrt(sum / chunk.length);
      this.calibration?.push(this.raw);
      feed?.(chunk);
    });
    await this.calibrate();
    void this.startOffline(this.ctx.sampleRate).then((f) => (f ? (feed = f) : this.startBrowser()));
  }

  /** Hand raw audio chunks to `onChunk`. Some sandboxed pages refuse to load worklets, so there is a fallback. */
  private async listen(ctx: AudioContext, source: AudioNode, onChunk: (c: Float32Array) => void) {
    const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
    try {
      await ctx.audioWorklet.addModule(url);
      const tap = new AudioWorkletNode(ctx, 'tap');
      tap.port.onmessage = (e: MessageEvent<Float32Array>) => onChunk(e.data);
      source.connect(tap);
      tap.connect(ctx.destination); // keeps the node pulled; it outputs silence
    } catch {
      const tap = ctx.createScriptProcessor(1024, 1, 1);
      tap.onaudioprocess = (e) => onChunk(e.inputBuffer.getChannelData(0).slice());
      source.connect(tap);
      tap.connect(ctx.destination);
      this.cleanup.push(() => (tap.onaudioprocess = null));
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  /** Listen to the room for one second and treat that as silence. */
  async calibrate() {
    this.status = 'calibrating';
    this.calibration = [];
    await new Promise((r) => setTimeout(r, 1000));
    const sorted = this.calibration.sort((a, b) => a - b);
    this.calibration = null;
    const noise = sorted[Math.floor(sorted.length * 0.8)] ?? 0.002;
    this.floorDb = Math.min(-25, Math.max(-70, 20 * Math.log10(noise + 1e-6)));
    this.status = 'live';
  }

  /** Call once per frame. Returns throttle 0..1. */
  update(dt: number, now: number): number {
    if (this.status !== 'live') return 0;
    const db = 20 * Math.log10(this.raw + 1e-6);
    const target = Math.min(1, Math.max(0, (db - this.floorDb - 6) / (30 / this.sensitivity)));
    // Slow attack so the word "stop" doesn't launch the truck before it is recognised.
    const tau = target > this.level ? 0.25 : 0.35;
    this.level += (target - this.level) * Math.min(1, dt / tau);
    this.brake.update(this.level, now);
    return this.level < 0.04 ? 0 : this.level;
  }

  private async startOffline(sampleRate: number) {
    try {
      const head = await fetch(MODEL_URL, { method: 'HEAD' });
      if (!head.ok || head.headers.get('content-type')?.includes('text/html')) return null;
      const { createModel } = await import('vosk-browser');
      const model = await createModel(new URL(MODEL_URL, location.href).href);
      // A two-entry grammar makes keyword spotting fast and tolerant of engine noise.
      const rec = new model.KaldiRecognizer(sampleRate, '["stop", "[unk]"]');
      const hear = (text?: string) => { if (/\bstop\b/i.test(text ?? '')) this.brake.engage(performance.now() / 1000); };
      let lastPartial = '';
      rec.on('partialresult', (m: any) => {
        const text: string = m.result.partial;
        if (text !== lastPartial) hear(text);
        lastPartial = text;
      });
      rec.on('result', (m: any) => { if (!lastPartial.includes('stop')) hear(m.result.text); lastPartial = ''; });
      this.engine = 'offline';
      this.cleanup.push(() => { rec.remove(); model.terminate(); });
      return (chunk: Float32Array) => rec.acceptWaveformFloat(chunk, sampleRate);
    } catch (err) {
      console.warn('Offline recogniser failed to load', err);
      return null;
    }
  }

  /** Fallback for desktop and mobile browsers. Android WebView (the APK) does not provide this API. */
  private startBrowser() {
    const Ctor = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
    if (!Ctor) return;
    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = 'en-US';
    let alive = true;
    const heard = new Set<number>();
    rec.onresult = (e: any) => {
      for (let i = e.resultIndex; i < e.results.length; i++)
        if (!heard.has(i) && /\bstop\b/i.test(e.results[i][0].transcript)) {
          heard.add(i);
          this.brake.engage(performance.now() / 1000);
        }
    };
    rec.onerror = (e: any) => { if (['not-allowed', 'service-not-allowed', 'network'].includes(e.error)) { alive = false; this.engine = 'button'; } };
    rec.onend = () => {
      heard.clear();
      if (alive) setTimeout(() => { try { rec.start(); } catch { /* already running */ } }, 250);
    };
    try { rec.start(); this.engine = 'browser'; } catch { return; }
    this.cleanup.push(() => { alive = false; rec.abort(); });
  }

  dispose() {
    this.cleanup.forEach((f) => f());
    this.cleanup = [];
    this.stream?.getTracks().forEach((t) => t.stop());
    void this.ctx?.close();
    this.status = 'idle';
  }
}
