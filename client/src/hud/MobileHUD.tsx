/** Landscape touch UI: menus, room lobby, in-race instruments and controls. */
import { useState, type PointerEvent, type ReactNode } from 'react';
import type { Result, RoomInfo } from '../../../shared/types';
import type { Controls, HudState } from '../game/Game';
import type { SaveData } from '../game/save';
import { sanitizeLook } from '../data/CharacterCatalog';
import { portrait } from '../game/portrait';
import { CHALLENGES } from '../../../shared/challenges';
import { DIFFICULTY } from '../../../shared/DifficultyConfig';

function Levels({ value, onPick, locked }: { value: number; onPick: (d: number) => void; locked?: boolean }) {
  return <div className="row">{DIFFICULTY.map((d, i) => <button key={d.name} disabled={locked} className={value === i ? 'big' : 'big off'} onClick={() => onPick(i)}>{d.name}</button>)}</div>;
}

const ART = `<svg class="art" viewBox="0 0 400 150" aria-hidden="true"><circle cx="340" cy="34" r="18" fill="#fff3c4"/><path d="M0 120L70 62l45 40 60-66 70 78 50-42 105 60v18H0z" fill="#3b2466"/><path d="M175 36l-30 84h90l-30-84z" fill="#4dff88" opacity=".3"/><ellipse cx="190" cy="36" rx="42" ry="11" fill="#c9d0e4"/><path d="M172 32a18 16 0 0136 0z" fill="#4dff88"/><rect y="128" width="400" height="22" fill="#14101f"/><path d="M0 140H400" stroke="#ffd21f" stroke-width="3" stroke-dasharray="22 16"/><g class="truck"><rect x="40" y="112" width="96" height="12" fill="#e8462f"/><path d="M136 124V94h24l16 18v12z" fill="#ffd21f"/><path d="M145 100h13l9 11h-22z" fill="#8fd8ff"/><rect x="58" y="90" width="58" height="22" rx="11" fill="#48505c"/><circle cx="87" cy="101" r="6" fill="#4dff88"/><path d="M70 89v24M104 89v24" stroke="#111" stroke-width="3"/><g fill="#111" stroke="#c9d0e4" stroke-width="3"><circle cx="58" cy="127" r="9"/><circle cx="84" cy="127" r="9"/><circle cx="158" cy="127" r="9"/></g></g></svg>`;
const clock = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
const tone = (v: number) => (v > 60 ? '#3dff7a' : v > 30 ? '#ffb020' : '#ff3b3b');

function Hold({ onHold, className, children }: { onHold: (down: boolean) => void; className: string; children: ReactNode }) {
  const press = (e: PointerEvent<HTMLButtonElement>) => { e.currentTarget.setPointerCapture(e.pointerId); onHold(true); };
  return (
    <button className={className} onPointerDown={press} onPointerUp={() => onHold(false)} onPointerCancel={() => onHold(false)} onLostPointerCapture={() => onHold(false)}>
      {children}
    </button>
  );
}

export function Menu(p: { save: SaveData; onChange: (s: SaveData) => void; onSolo: () => void; onMulti: () => void; onGarage: () => void }) {
  const { save } = p;
  return (
    <div className="panel title">
      <h1>DOOMSDAY<span>DELIVERY</span></h1>
      <div dangerouslySetInnerHTML={{ __html: ART }} />
      <b className="plate">HORN OK PLEASE</b>
      <Levels value={save.difficulty ?? 1} onPick={(d) => p.onChange({ ...save, difficulty: d })} />
      <div className="row">
        <button className="big" onClick={p.onSolo}>Single Player</button>
        <button className="big alt" onClick={p.onMulti}>Multiplayer</button>
      </div>
      <p>Gas on the right, steer on the left. Clamp the bomb before the rough bits.</p>
      <button className="big garage-btn" onClick={p.onGarage}>🧢 Garage · {save.coins} 🪙</button>
      <Settings save={save} onChange={p.onChange} />
      {save.bestTime !== null && <p>Best delivery {clock(save.bestTime)} · best integrity {save.bestIntegrity.toFixed(0)}% · medals: {save.medals.join(', ')}</p>}
    </div>
  );
}

function Settings({ save, onChange }: { save: SaveData; onChange: (s: SaveData) => void }) {
  return (
    <div className="row small">
      <label><input type="checkbox" checked={save.tilt} onChange={(e) => onChange({ ...save, tilt: e.target.checked })} /> Tilt to steer</label>
    </div>
  );
}

export function Lobby(p: {
  save: SaveData; onChange: (s: SaveData) => void; room: RoomInfo | null; myId: string; error: string;
  onChallenge: (c: number) => void; onLevel: (d: number) => void; onCreate: () => void; onJoin: (code: string) => void; onMode: (m: 'coop' | 'versus') => void; onStart: () => void; onBack: () => void; onGarage: () => void;
}) {
  const [code, setCode] = useState('');
  const { room, save } = p;
  const host = room?.hostId === p.myId;
  return (
    <div className="panel">
      {!room ? (
        <>
          <h2>Multiplayer</h2>
          <div className="row">
            <input value={save.name} maxLength={14} placeholder="Your name" onChange={(e) => p.onChange({ ...save, name: e.target.value })} />
            <input className="wide" value={save.server} inputMode="url" placeholder="Server URL" onChange={(e) => p.onChange({ ...save, server: e.target.value.trim() })} />
          </div>
          <div className="row">
            <button className="big" onClick={p.onCreate}>Create room</button>
            <input className="code" value={code} maxLength={4} placeholder="CODE" onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))} />
            <button className="big alt" disabled={code.length !== 4} onClick={() => p.onJoin(code)}>Join</button>
          </div>
        </>
      ) : (
        <>
          <h2>Room <b className="code">{room.code}</b></h2>
          <div className="row">
            {(['coop', 'versus'] as const).map((m) => (
              <button key={m} disabled={!host} className={room.mode === m ? 'big' : 'big off'} onClick={() => p.onMode(m)}>
                {m === 'coop' ? 'Co-op Convoy' : 'Versus Race'}
              </button>
            ))}
          </div>
          <Levels value={room.difficulty} locked={!host} onPick={p.onLevel} />
          <div className="row">{CHALLENGES.map((c, i) => <button key={c.name} disabled={!host} className={room.challenge === i ? 'big' : 'big off'} onClick={() => p.onChallenge(i)}>{c.name}</button>)}</div>
          <p>{CHALLENGES[room.challenge].hint}{room.mode === 'versus' && ' Honk to rattle nearby rivals.'}</p>
          <div className="row">{room.players.map((x) => <span key={x.id} className="chip"><img src={portrait(sanitizeLook(x.look))} alt="" />{x.name}{x.id === room.hostId ? ' ★' : ''}</span>)}</div>
          <button onClick={p.onGarage}>Change driver</button>
          {host
            ? <button className="big" disabled={room.players.length < 2} onClick={p.onStart}>{room.players.length < 2 ? 'Waiting for friends…' : 'Start'}</button>
            : <p>Waiting for the host to start…</p>}
        </>
      )}
      {p.error && <p className="error">{p.error}</p>}
      <button onClick={p.onBack}>Back</button>
    </div>
  );
}

export function Hud(p: {
  hud: HudState; controls: Controls; onQuit: () => void;
}) {
  const h = p.hud;
  return (
    <div className={`hud ${h.integrity < 30 ? 'danger' : ''}`}>
      <div className="top">
        <div className="card">
          <small>BOMB INTEGRITY</small>
          <strong style={{ color: tone(h.integrity) }}>{Math.ceil(h.integrity)}%</strong>
          <div className="bar"><i style={{ width: `${h.integrity}%`, background: tone(h.integrity) }} /></div>
        </div>
        <div className="card grow">
          <small>{h.coins} coins · {DIFFICULTY[h.diff].name} · {h.zone} · {clock(h.time)} · {h.speed} km/h</small>
          <div className="bar route">
            <i style={{ width: `${h.progress * 100}%` }} />
            {h.others.map((o, i) => <b key={i} style={{ left: `${o.progress * 100}%` }} title={o.name} />)}
          </div>
          {h.others.map((o, i) => (
            <div key={i} className="peer">
              {o.name} <em style={{ color: tone(o.integrity) }}>{Math.ceil(o.integrity)}%</em>
              <span className="bar mini"><i style={{ width: `${o.mic * 100}%` }} /></span>{o.braking && ' STOP'}
            </div>
          ))}
        </div>
        <button onClick={p.onQuit}>Quit</button>
      </div>
      {h.scan && !h.delivered && <div className="warn">{h.scan === 'warn' ? 'UFO paakka pogudhu, slow pannu' : 'SCAN-u! Brake pudi da!'}</div>}
      {h.closeCall && <div className="banner ok">CLOSE CALL! +50 Coins</div>}
      {h.countdown > 0 && <div className="banner">{h.countdown}</div>}
      {h.warning && !h.delivered && <div className="warn">⚠ PAARAI VARUDHU!</div>}
      {h.exploded && <div className="banner boom">DUMEEL!<small>{h.diff === 2 ? 'Back to the very start' : 'Respawning'}</small></div>}
      {h.delivered && <div className="banner ok">VETRI! DELIVERY OVER!</div>}
      <div className="controls">
        <div className="steer">
          <Hold className="pad" onHold={(d) => (p.controls.left = d)}>◀</Hold>
          <Hold className="pad" onHold={(d) => (p.controls.right = d)}>▶</Hold>
        </div>
        <button className="stop clamp" disabled={h.cool > 0} onPointerDown={() => (p.controls.clampUntil = performance.now() / 1000 + 0.2)}>{h.cool > 0 ? h.cool : 'Clamp'}</button>
        <Hold className="stop" onHold={(d) => (p.controls.brake = d)}>Brake</Hold>
        <Hold className="pad gas" onHold={(d) => (p.controls.gas = d)}>Gas</Hold>
      </div>
    </div>
  );
}

const PRANKS = [
  { button: '🎁 Claim your 10,000 coins', reveal: 'Congratulations! 10,000 IDLIS credited. 🍚🍚🍚 Sambar sold separately.' },
  { button: '💰 Withdraw your 10,000 coins', reveal: 'Processing... 99%... 99%... GST 10,000 coins. Balance: 0. Thank you for banking with Anna! 🙏' },
];

/** Easy and Medium get a home-made gag; Hardcore keeps the classic. */
function Prank({ diff }: { diff: number }) {
  const [open, setOpen] = useState(false);
  if (diff === 2)
    return <a className="big reward" href="https://www.youtube.com/watch?v=dQw4w9WgXcQ" target="_blank" rel="noopener noreferrer">🎁 Claim your 10,000 coins</a>;
  const prank = PRANKS[diff] ?? PRANKS[1];
  return open
    ? <p className="reward" role="status">{prank.reveal}</p>
    : <button className="big reward" onClick={() => setOpen(true)}>{prank.button}</button>;
}

export function Results(p: { diff: number; title: string; rows: Result[]; note: string; onAgain?: () => void; onMenu: () => void; onPhoto: () => void }) {
  return (
    <div className="panel dock">
      <h2>{p.title}</h2>
      <table><tbody>
        {p.rows.map((r, i) => (
          <tr key={r.id}>
            <td>{i + 1}</td><td>{r.name}</td><td>{r.finished ? clock(r.time) : 'did not finish'}</td>
            <td style={{ color: tone(r.integrity) }}>{r.integrity.toFixed(0)}%</td><td>{r.explosions ? `${r.explosions} boom${r.explosions > 1 ? 's' : ''}` : ''}</td>
          </tr>
        ))}
      </tbody></table>
      <p>{p.note}</p>
      <Prank diff={p.diff} />
      <div className="row">
        {p.onAgain && <button className="big" onClick={p.onAgain}>Race again</button>}
        <button onClick={p.onPhoto}>📸 Photo mode</button>
        <button className="big alt" onClick={p.onMenu}>Menu</button>
      </div>
    </div>
  );
}
