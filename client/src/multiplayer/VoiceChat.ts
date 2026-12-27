import type { Socket } from 'socket.io-client';

interface Peer { pc: RTCPeerConnection; audio: HTMLAudioElement; meter?: AnalyserNode; queue: Promise<unknown> }

export class VoiceChat {
  muted = false; deaf = false; ptt = false; held = false;
  private peers = new Map<string, Peer>();
  private socket?: Socket;
  private stream?: MediaStream;
  private ready: Promise<void> = Promise.resolve();
  private ctx?: AudioContext;
  private mine?: AnalyserNode;

  /** Call from a tap, so the browser allows audio. */
  start() {
    this.ctx ??= new AudioContext();
    void this.ctx.resume();
    if (this.stream) return;
    this.ready = navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      .then((s) => { this.stream = s; this.mine = this.meter(s); this.apply(); })
      .catch(() => {}); // no mic: listen only
  }

  attach(socket: Socket) {
    this.sync([]);
    this.socket = socket;
    socket.on('vc-offer', ({ from, data }) => this.run(from, async (pc) => {
      await pc.setRemoteDescription(data);
      await this.addMic(pc);
      await pc.setLocalDescription();
      socket.emit('vc-answer', { to: from, data: pc.localDescription });
    }));
    socket.on('vc-answer', ({ from, data }) => this.run(from, (pc) => pc.setRemoteDescription(data)));
    socket.on('vc-ice-candidate', ({ from, data }) => this.run(from, (pc) => pc.addIceCandidate(data)));
  }

  /** Match connections to the room roster. One side of each pair offers. */
  sync(ids: string[]) {
    const me = this.socket?.id ?? '';
    for (const [id, p] of this.peers) if (!ids.includes(id)) { p.pc.close(); p.audio.srcObject = null; this.peers.delete(id); }
    for (const id of ids)
      if (id !== me && me > id && !this.peers.has(id))
        this.run(id, async (pc) => {
          pc.addTransceiver('audio');
          await this.addMic(pc);
          await pc.setLocalDescription();
          this.socket?.emit('vc-offer', { to: id, data: pc.localDescription });
        });
  }

  private async addMic(pc: RTCPeerConnection) {
    await this.ready;
    const track = this.stream?.getAudioTracks()[0];
    const t = pc.getTransceivers()[0];
    if (!track || !t) return;
    t.direction = 'sendrecv';
    await t.sender.replaceTrack(track);
  }

  private run(id: string, job: (pc: RTCPeerConnection) => Promise<unknown>) {
    let p = this.peers.get(id);
    if (!p) {
      const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
      const peer: Peer = { pc, audio: new Audio(), queue: this.ready };
      pc.onicecandidate = (e) => { if (e.candidate) this.socket?.emit('vc-ice-candidate', { to: id, data: e.candidate }); };
      pc.ontrack = (e) => {
        const s = new MediaStream([e.track]);
        peer.audio.srcObject = s;
        peer.audio.muted = this.deaf;
        void peer.audio.play().catch(() => {});
        peer.meter = this.meter(s);
      };
      this.peers.set(id, (p = peer));
    }
    const { pc } = p;
    p.queue = p.queue.then(async () => {
      await job(pc);
    }).catch((e) => console.warn('voice', e));
  }

  private meter(s: MediaStream) {
    const a = this.ctx!.createAnalyser();
    a.fftSize = 256;
    this.ctx!.createMediaStreamSource(s).connect(a);
    return a;
  }

  speaking(id: string) {
    const a = id === this.socket?.id ? (this.live ? this.mine : undefined) : this.peers.get(id)?.meter;
    if (!a) return false;
    const d = new Uint8Array(a.fftSize);
    a.getByteTimeDomainData(d);
    return d.some((v) => Math.abs(v - 128) > 8);
  }

  get live() { return !!this.stream && !this.muted && (!this.ptt || this.held); }

  apply() {
    this.stream?.getAudioTracks().forEach((t) => (t.enabled = this.live));
    this.peers.forEach((p) => (p.audio.muted = this.deaf));
  }

  close() {
    this.sync([]);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = this.mine = undefined;
  }
}
