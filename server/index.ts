/** Authoritative room server. Clients send only inputs; the server simulates and broadcasts snapshots. */
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { Server, type Socket } from 'socket.io';
import { createTruck, raceScore, stepRace } from '../shared/TruckPhysics';
import { NET_HZ, NO_INPUT, SIM_HZ, type Input, type Result, type RoomInfo, type TruckState } from '../shared/types';

import { sanitizeLook, type DriverLook } from '../client/src/data/CharacterCatalog';

const MAX_PLAYERS = 4;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const COUNTDOWN = 3;
const RACE_LIMIT = 2700;

interface Player { id: string; name: string; look: DriverLook; input: Input; heard: number; truck: TruckState }
interface Room {
  code: string; mode: 'coop' | 'versus'; hostId: string; difficulty: number; challenge: number; phase: RoomInfo['phase'];
  players: Player[]; clock: number; ticks: number; timer?: NodeJS.Timeout;
}

const num = (x: unknown, lo: number, hi: number) =>
  typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : 0;
const cleanName = (x: unknown) => String(x ?? '').replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 14) || 'Driver';

export function startServer(port: number) {
  const http = createServer((_req, res) => res.end('doomsday-delivery server ok\n'));
  const io = new Server(http, { cors: { origin: '*' }, maxHttpBufferSize: 16384 });
  const rooms = new Map<string, Room>();

  const info = (r: Room): RoomInfo => ({
    code: r.code, mode: r.mode, hostId: r.hostId, difficulty: r.difficulty, challenge: r.challenge, phase: r.phase,
    players: r.players.map((p, slot) => ({ id: p.id, name: p.name, slot, look: p.look })),
  });
  const announce = (r: Room) => io.to(r.code).emit('room', info(r));

  function newCode() {
    let code: string;
    do code = Array.from({ length: 4 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
    while (rooms.has(code));
    return code;
  }

  function stop(r: Room) {
    clearInterval(r.timer);
    r.timer = undefined;
  }

  function finish(r: Room) {
    stop(r);
    r.phase = 'results';
    const results: Result[] = r.players.map((p) => ({
      id: p.id, name: p.name, time: p.truck.time, integrity: p.truck.integrity,
      explosions: p.truck.explosions, finished: p.truck.finished, score: raceScore(p.truck),
    }));
    results.sort((a, b) => Number(b.finished) - Number(a.finished) || a.score - b.score);
    announce(r);
    io.to(r.code).emit('results', results);
  }

  function snapshot(r: Room) {
    io.to(r.code).volatile.emit('snap', {
      t: r.clock,
      trucks: r.players.map((p) => ({ ...p.truck, hit: p.truck.hit.slice(-40), id: p.id, steer: p.input.steer, mic: p.input.mic })),
    });
  }

  function start(r: Room) {
    stop(r);
    r.phase = 'racing';
    r.clock = -COUNTDOWN;
    r.ticks = 0;
    const seed = Math.floor(Math.random() * 1e9);
    r.players.forEach((p, i) => {
      p.truck = createTruck(i, r.players.length, r.mode === 'coop', r.difficulty);
      p.truck.chal = r.challenge;
      p.truck.seed = seed;
      p.input = { ...NO_INPUT };
    });
    announce(r);
    let last = performance.now(), acc = 0, firstFinish = 0;
    const dt = 1 / SIM_HZ;
    r.timer = setInterval(() => {
      const now = performance.now();
      acc = Math.min(0.25, acc + (now - last) / 1000); // catch up, but never spiral
      last = now;
      while (acc >= dt) {
        acc -= dt;
        r.clock += dt;
        r.ticks++;
        if (r.clock > 0) {
          const inputs = r.players.map((p) =>
            now - p.heard > 1000 ? { ...NO_INPUT, brake: true } : p.input); // lag: hold still
          stepRace(r.players.map((p) => p.truck), inputs, dt, r.clock, r.mode === 'coop');
        }
        if (r.ticks % (SIM_HZ / NET_HZ) === 0) snapshot(r);
      }
      const done = r.players.filter((p) => p.truck.finished).length;
      if (done && !firstFinish) firstFinish = r.clock;
      const straggler = r.mode === 'versus' && firstFinish && r.clock - firstFinish > 180;
      if (done === r.players.length || straggler || r.clock > RACE_LIMIT) finish(r);
    }, 1000 / SIM_HZ);
  }

  io.on('connection', (socket: Socket) => {
    let room: Room | undefined;

    function leave() {
      if (!room) return;
      const r = room;
      room = undefined;
      socket.leave(r.code);
      r.players = r.players.filter((p) => p.id !== socket.id);
      if (!r.players.length) { stop(r); rooms.delete(r.code); return; }
      if (r.hostId === socket.id) r.hostId = r.players[0].id;
      announce(r);
    }

    function enter(r: Room, name: unknown, look: unknown, ack: (res: object) => void) {
      r.players.push({ id: socket.id, name: cleanName(name), look: sanitizeLook(look), input: { ...NO_INPUT }, heard: 0, truck: createTruck() });
      room = r;
      socket.join(r.code);
      ack({ ok: true, room: info(r) });
      announce(r);
    }

    const reply = (ack: unknown) => (typeof ack === 'function' ? (ack as (res: object) => void) : () => {});

    socket.on('create', (msg, ack) => {
      leave();
      const code = newCode();
      const r: Room = {
        code, mode: msg?.mode === 'versus' ? 'versus' : 'coop', hostId: socket.id, challenge: 0, difficulty: [0, 1, 2].includes(msg?.difficulty) ? msg.difficulty : 1,
        phase: 'lobby', players: [], clock: 0, ticks: 0,
      };
      rooms.set(code, r);
      enter(r, msg?.name, msg?.look, reply(ack));
    });

    socket.on('join', (msg, ack) => {
      leave();
      const r = rooms.get(String(msg?.code ?? '').toUpperCase());
      if (!r) return reply(ack)({ ok: false, error: 'No room with that code' });
      if (r.phase === 'racing') return reply(ack)({ ok: false, error: 'That race has already started' });
      if (r.players.length >= MAX_PLAYERS) return reply(ack)({ ok: false, error: 'Room is full' });
      enter(r, msg?.name, msg?.look, reply(ack));
    });

    // Changing clothes is allowed between races only.
    socket.on('look', (look) => {
      const p = room?.players.find((x) => x.id === socket.id);
      if (!room || !p || room.phase === 'racing') return;
      p.look = sanitizeLook(look);
      announce(room);
    });

    socket.on('mode', (mode) => {
      if (!room || room.hostId !== socket.id || room.phase === 'racing') return;
      room.mode = mode === 'versus' ? 'versus' : 'coop';
      announce(room);
    });

    socket.on('start', () => {
      if (!room || room.hostId !== socket.id || room.phase === 'racing' || room.players.length < 2) return;
      start(room);
    });

    socket.on('input', (m) => {
      const p = room?.players.find((x) => x.id === socket.id);
      if (!p) return;
      p.heard = performance.now();
      p.input = { steer: num(m?.steer, -1, 1), throttle: num(m?.throttle, 0, 1), brake: m?.brake === true, clamp: m?.clamp === true, prank: m?.prank === true, mic: num(m?.mic, 0, 1) };
    });

    socket.on('difficulty', (d) => {
      if (!room || room.hostId !== socket.id || room.phase === 'racing' || ![0, 1, 2].includes(d)) return;
      room.difficulty = d;
      announce(room);
    });
    socket.on('challenge', (c) => {
      if (!room || room.hostId !== socket.id || room.phase === 'racing' || ![0, 1, 2, 3].includes(c)) return;
      room.challenge = c;
      announce(room);
    });
    // Voice signalling is relayed only between members of the same room.
    for (const ev of ['vc-offer', 'vc-answer', 'vc-ice-candidate'])
      socket.on(ev, (m) => {
        if (room?.players.some((p) => p.id === m?.to)) io.to(m.to).emit(ev, { from: socket.id, data: m.data });
      });
    socket.on('leave', leave);
    socket.on('disconnect', leave);
  });

  http.listen(port, '0.0.0.0', () => console.log(`Doomsday Delivery server on :${port}`));
  return { io, http, rooms, close: () => { rooms.forEach(stop); io.close(); } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) startServer(Number(process.env.PORT) || 3001);
