import { io, type Socket } from 'socket.io-client';
import type { Result, RoomInfo, Snapshot } from '../../../shared/types';

export class Net {
  socket?: Socket;
  room: RoomInfo | null = null;
  snaps: { at: number; snap: Snapshot }[] = [];
  onRoom: (r: RoomInfo | null) => void = () => {};
  onResults: (r: Result[]) => void = () => {};
  onError: (message: string) => void = () => {};

  onSocket: (s: Socket) => void = () => {};

  get id() { return this.socket?.id ?? ''; }

  private connect(url: string) {
    this.close();
    const s = (this.socket = io(url, { transports: ['websocket'], timeout: 5000, reconnection: false }));
    this.onSocket(s);
    s.on('room', (r: RoomInfo) => { this.room = r; this.onRoom(r); });
    s.on('results', (r: Result[]) => this.onResults(r));
    s.on('snap', (snap: Snapshot) => {
      this.snaps.push({ at: performance.now() / 1000, snap });
      if (this.snaps.length > 30) this.snaps.shift();
    });
    s.on('connect_error', () => this.onError(`Can't reach the server at ${url}`));
    s.on('disconnect', (reason) => { if (reason !== 'io client disconnect') this.onError('Lost connection to the server'); });
    return s;
  }

  enter(url: string, event: 'create' | 'join', msg: object) {
    const s = this.connect(url);
    s.emit(event, msg, (res: { ok: boolean; error?: string; room?: RoomInfo }) => {
      if (!res.ok) { this.onError(res.error!); this.close(); return; }
      this.room = res.room!;
      this.onRoom(this.room);
    });
  }

  close() {
    this.socket?.disconnect();
    this.socket = undefined;
    this.room = null;
    this.snaps = [];
  }
}
