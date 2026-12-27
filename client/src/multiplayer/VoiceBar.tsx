import { useEffect, useState } from 'react';
import type { RoomInfo } from '../../../shared/types';
import type { VoiceChat } from './VoiceChat';
import { sanitizeLook } from '../data/CharacterCatalog';
import { portrait } from '../game/portrait';

export function VoiceBar({ vc, room }: { vc: VoiceChat; room: RoomInfo }) {
  const [, tick] = useState(0);
  useEffect(() => { const id = setInterval(() => tick((n) => n + 1), 150); return () => clearInterval(id); }, []);
  const set = (change: Partial<VoiceChat>) => { Object.assign(vc, change); vc.apply(); };
  return (
    <div className="vc">
      {room.players.map((p) => <span key={p.id} className={vc.speaking(p.id) ? 'talking' : ''}><img src={portrait(sanitizeLook(p.look))} alt="" />{p.name}</span>)}
      <button onClick={() => set({ muted: !vc.muted })}>{vc.muted ? 'Unmute' : 'Mute'}</button>
      <button onClick={() => set({ deaf: !vc.deaf })}>{vc.deaf ? 'Undeafen' : 'Deafen'}</button>
      <button onClick={() => set({ ptt: !vc.ptt })}>{vc.ptt ? 'Push-to-talk on' : 'Open mic'}</button>
      {vc.ptt && <button onPointerDown={() => set({ held: true })} onPointerUp={() => set({ held: false })} onPointerLeave={() => set({ held: false })}>Hold to talk</button>}
    </div>
  );
}
