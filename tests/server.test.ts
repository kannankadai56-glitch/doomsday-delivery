import assert from 'node:assert/strict';
import { io, type Socket } from 'socket.io-client';
import { startServer } from '../server/index';
import { FINISH_S } from '../shared/TruckPhysics';
import type { Result, RoomInfo, Snapshot } from '../shared/types';

const PORT = 3999;
const server = startServer(PORT);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const connect = () => new Promise<Socket>((res) => { const s = io(`http://localhost:${PORT}`, { transports: ['websocket'] }); s.on('connect', () => res(s)); });
const ask = (s: Socket, ev: string, msg: object) => new Promise<{ ok: boolean; error?: string; room?: RoomInfo }>((res) => s.emit(ev, msg, res));

const [a, b, c, d, e] = await Promise.all([connect(), connect(), connect(), connect(), connect()]);
const made = await ask(a, 'create', { name: 'Ana', mode: 'coop' });
const code = made.room!.code;
assert.match(code, /^[A-Z]{4}$/);
assert.equal((await ask(b, 'join', { code: 'zzzz9', name: 'x' })).ok, false);
assert.equal((await ask(b, 'join', { code: code.toLowerCase(), name: 'Bo' })).ok, true);
await ask(c, 'join', { code, name: 'C' });
await ask(d, 'join', { code, name: 'D' });
assert.equal((await ask(e, 'join', { code, name: 'E' })).error, 'Room is full');
c.disconnect(); d.disconnect(); await sleep(100);

const snaps: Snapshot[] = [];
a.on('snap', (s: Snapshot) => snaps.push(s));
let results: Result[] | undefined;
a.on('results', (r: Result[]) => (results = r));
b.emit('start'); await sleep(100);
assert.equal(server.rooms.get(code)!.phase, 'lobby', 'only the host may start');
a.emit('start');
const pump = setInterval(() => { for (const s of [a, b]) s.emit('input', { throttle: 99, steer: 'junk', brake: false, mic: 0.5 }); }, 50);
await sleep(5000);
const last = snaps.at(-1)!;
const rate = snaps.length / 5;
assert(rate > 17 && rate < 22, `snapshot rate ${rate}`);
assert(last.trucks.every((t) => t.v > 3 && t.v <= 22.01), 'throttle is clamped and applied');
assert.equal((await ask(e, 'join', { code, name: 'late' })).error, 'That race has already started');

for (const p of server.rooms.get(code)!.players) p.truck.s = FINISH_S - 0.5;
await sleep(600);
clearInterval(pump);
assert.equal(results?.length, 2);
assert(results!.every((r) => r.finished));
console.log(`server tests passed (room ${code}, ${rate.toFixed(1)} snapshots/s)`);
a.disconnect(); b.disconnect(); e.disconnect(); await sleep(100);
assert.equal(server.rooms.size, 0, 'empty rooms are removed');
server.close();
process.exit(0);
