import { useEffect, useRef, useState } from 'react';
import type { Result, RoomInfo } from '../../shared/types';
import { Game, type HudState } from './game/Game';
import { Net } from './game/net';
import { SKINS, load, payDelivery, recordDelivery, store, type SaveData } from './game/save';
import { NEAR_MISS_COINS, deliveryCoins } from './data/CharacterCatalog';
import { GarageModal } from './ui/GarageModal';
import { ENDING, bombMuted, playStory, setBombMuted, speak } from './story';
import { VoiceChat } from './multiplayer/VoiceChat';
import { VoiceBar } from './multiplayer/VoiceBar';
import { DIFFICULTY } from '../../shared/DifficultyConfig';
import { Hud, Lobby, Menu, Results } from './hud/MobileHUD';

type Screen = 'menu' | 'lobby' | 'play' | 'results';

export function App() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [services] = useState(() => ({ vc: new VoiceChat(), net: new Net() }));
  const game = useRef<Game | null>(null);
  const [screen, setScreen] = useState<Screen>('menu');
  const [save, setSave] = useState<SaveData>(load);
  const saveRef = useRef(save);
  const [hud, setHud] = useState<HudState | null>(null);
  const [room, setRoom] = useState<RoomInfo | null>(null);
  const [error, setError] = useState('');
  const [results, setResults] = useState<{ title: string; rows: Result[]; note: string; online: boolean; diff: number } | null>(null);
  const { vc, net } = services;
  const [line, setLine] = useState('');
  const [quiet, setQuiet] = useState(bombMuted);
  const [garage, setGarage] = useState(false);
  const [photo, setPhoto] = useState(false);
  useEffect(() => {
    if (!line) return;
    const id = setTimeout(() => setLine(''), 3000);
    return () => clearTimeout(id);
  }, [line]);
  const honk = () => {
    if ((hud?.honkCool ?? 0) > 0) return;
    game.current!.controls.prankUntil = performance.now() / 1000 + 0.2;
    const a = new AudioContext(), o = a.createOscillator(), g = a.createGain();
    o.type = 'square'; o.frequency.value = 240 + Math.random() * 120; g.gain.value = 0.08;
    o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + 0.25);
    o.onended = () => void a.close();
    game.current!.say(['Paaah! Enna sound-u!', 'Chinna pullathanama irukku.', 'Kazhugu kooda thirumbi kathudhu.', 'Once more! Once more!'], true);
  };
  const color = () => SKINS.find((s) => s.id === saveRef.current.skin)!.color;

  const change = (next: SaveData) => { saveRef.current = next; setSave(next); store(next); };
  net.onSocket = (s) => vc.attach(s);
  if (game.current) { game.current.look = save.look; game.current.paint = color(); }
  if (game.current) game.current.traffic.ducked = () => net.room?.players.some((p) => p.id !== net.id && vc.speaking(p.id)) ?? false;

  useEffect(() => {
    const g = (game.current = new Game(canvas.current!, net));
    g.onHud = setHud;
    g.onSay = (l) => { setLine(l); speak(l); };
    g.look = saveRef.current.look;
    g.paint = color();
    g.onNearMiss = (n) => change({ ...saveRef.current, coins: saveRef.current.coins + n * NEAR_MISS_COINS });
    let timer = 0;
    g.onFinish = (time, integrity) => {
      if (net.room) return; // the server decides online results
      const level = saveRef.current.difficulty ?? 1;
      const { data, fresh } = recordDelivery(payDelivery(saveRef.current, level), time, integrity);
      change(data);
      timer = window.setTimeout(() => {
        setResults({
          title: 'Order delivered!', online: false, diff: saveRef.current.difficulty ?? 1, note: [`${DIFFICULTY[saveRef.current.difficulty ?? 1].name}, ${DIFFICULTY[saveRef.current.difficulty ?? 1].mult}x`, saveRef.current.difficulty === 2 ? 'Hardcore Survivor badge!' : '', `+${deliveryCoins(level)} coins`, ...fresh].filter(Boolean).join(' · '),
          rows: [{ id: 'me', name: data.name, time, integrity, explosions: 0, score: 0, finished: true }],
        });
        playStory(() => setScreen('results'), ENDING, 'See results');
      }, 3500);
    };
    let phase = '';
    net.onRoom = (r) => {
      setRoom(r && { ...r });
      vc.sync(r?.players.map((p) => p.id) ?? []);
      if (r?.phase === 'racing' && phase !== 'racing') {
        g.start('online', color(), r.difficulty);
        setHud(null);
        setGarage(false);
        setPhoto(false);
        setScreen('play');
      }
      phase = r?.phase ?? '';
    };
    net.onResults = (rows) => {
      const coop = net.room?.mode === 'coop';
      const level = net.room?.difficulty ?? 1;
      const paid = rows.some((r) => r.id === net.id && r.finished);
      if (paid) change(payDelivery(saveRef.current, level));
      setResults({
        title: coop ? 'Convoy report' : `${rows[0].name} wins!`, rows, online: true, diff: net.room?.difficulty ?? 1,
        note: [coop ? '' : 'Ranked by time plus 0.5 s for every 1% of bomb damage.', paid ? `+${deliveryCoins(level)} coins` : ''].filter(Boolean).join(' · '),
      });
      setTimeout(() => setScreen('results'), 2500);
    };
    net.onError = (message) => { setError(message); g.stop(); setRoom(null); setScreen('lobby'); };
    return () => { clearTimeout(timer); g.dispose(); };
  }, []);

  // Keyboard controls for desktop testing.
  useEffect(() => {
    const key = (down: boolean) => (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return; // typing a name or room code
      const c = game.current!.controls;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') c.left = down;
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') c.right = down;
      else if (e.code === 'ArrowUp' || e.code === 'KeyW') c.gas = down;
      else if (e.code === 'KeyE') { if (down) c.clampUntil = performance.now() / 1000 + 0.2; }
      else if (e.code === 'Space' || e.code === 'ArrowDown' || e.code === 'KeyS') c.brake = down;
      else return;
      e.preventDefault(); // stops the page scrolling and Space "clicking" a focused button
    };
    const on = key(true), off = key(false);
    addEventListener('keydown', on);
    addEventListener('keyup', off);
    return () => { removeEventListener('keydown', on); removeEventListener('keyup', off); };
  }, []);

  useEffect(() => {
    const c = game.current!.controls;
    c.tiltOn = save.tilt;
    if (!save.tilt) return;
    const tilt = (e: DeviceOrientationEvent) => {
      // In landscape the device's beta axis is the steering wheel; its sign depends on which way up.
      const raw = (e.beta ?? 0) * (screenAngle() === 270 ? -1 : 1);
      c.tilt = Math.abs(raw) < 3 ? 0 : Math.max(-1, Math.min(1, raw / 25));
    };
    const screenAngle = () => window.screen.orientation?.angle ?? 90;
    addEventListener('deviceorientation', tilt);
    return () => removeEventListener('deviceorientation', tilt);
  }, [save.tilt]);

  const solo = async () => {
    net.close();
    setRoom(null);
    setHud(null);
    setScreen('play');
    vc.close();
    game.current!.start('solo', color(), saveRef.current.difficulty ?? 1);
  };
  const enter = (event: 'create' | 'join', code?: string) => {
    setError('');
    vc.start(); // must begin from a tap
    net.enter(saveRef.current.server, event, { name: saveRef.current.name, look: saveRef.current.look, code, mode: 'coop', difficulty: saveRef.current.difficulty ?? 1 });
  };
  const dress = (next: SaveData) => {
    const changed = JSON.stringify(next.look) !== JSON.stringify(saveRef.current.look);
    change(next);
    if (changed && net.room) net.socket?.emit('look', next.look);
  };
  const menu = () => {
    setPhoto(false);
    vc.close();
    net.close();
    game.current!.stop();
    setRoom(null);
    setError('');
    setScreen('menu');
  };

  return (
    <>
      <canvas ref={canvas} />
      {screen === 'menu' && <Menu save={save} onChange={change} onSolo={() => playStory(() => void solo())} onMulti={() => setScreen('lobby')} onGarage={() => setGarage(true)} />}
      {screen === 'lobby' && (
        <Lobby save={save} onChange={change} room={room} myId={net.id} error={error}
          onCreate={() => enter('create')} onJoin={(c) => enter('join', c)}
          onMode={(m) => net.socket?.emit('mode', m)} onStart={() => net.socket?.emit('start')} onBack={menu} onGarage={() => setGarage(true)} onChallenge={(c) => net.socket?.emit('challenge', c)} onLevel={(d) => net.socket?.emit('difficulty', d)} />
      )}
      {screen === 'play' && game.current && (
        <Hud hud={hud ?? EMPTY} controls={game.current.controls} onQuit={menu} />
      )}
      {room && (screen === 'lobby' || screen === 'play') && <VoiceBar vc={vc} room={room} />}
      {garage && (screen === 'menu' || screen === 'lobby') && <GarageModal save={save} onChange={dress} onClose={() => setGarage(false)} />}
      {photo && screen === 'results' && <button className="photo-exit" onClick={() => setPhoto(false)}>✕ Exit photo mode</button>}
      {screen === 'results' && results && !photo && (
        <Results {...results} onMenu={menu} onPhoto={() => setPhoto(true)}
          onAgain={results.online ? (room?.hostId === net.id ? () => net.socket?.emit('start') : undefined) : solo} />
      )}
      {screen === 'play' && (
        <>
          <button className="honk" onClick={honk}>{hud?.honkCool ? hud.honkCool : 'Honk'}</button>
          <button className="cam" onClick={() => { const g = game.current!; g.camMode = (g.camMode + 1) % 3; }}>🎥 View</button>
          <button className="mute" onClick={() => { setBombMuted(!quiet); setQuiet(!quiet); }}>{quiet ? '🔇 Mama off' : '🔊 Mama on'}</button>
          {line && <div className="bubble" role="status"><b>Bomb mama:</b> {line}</div>}
        </>
      )}
      <div className="rotate">Rotate your phone to landscape</div>
    </>
  );
}

const EMPTY: HudState = {
  speed: 0, integrity: 100, mic: 0, braking: false, progress: 0, zone: 'Desert Highway' , time: 0,
  diff: 1, cool: 0, scan: '', honkCool: 0, coins: 0, closeCall: false, countdown: 0, warning: false, exploded: false, delivered: false, others: [],
};
