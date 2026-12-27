/** The garage: truck paint and the driver locker. */
import { useState } from 'react';
import { SKINS, type SaveData } from '../game/save';
import { CharacterLocker } from './CharacterLocker';

export function GarageModal({ save, onChange, onClose }: { save: SaveData; onChange: (s: SaveData) => void; onClose: () => void }) {
  const [tab, setTab] = useState<'driver' | 'truck'>('driver');
  return (
    <div className="garage" role="dialog" aria-label="Garage">
      <div className="row head">
        <button className={tab === 'driver' ? 'big' : 'big off'} onClick={() => setTab('driver')}>DRIVER</button>
        <button className={tab === 'truck' ? 'big' : 'big off'} onClick={() => setTab('truck')}>TRUCK</button>
        <b className="coins" aria-live="polite">{save.coins} 🪙</b>
        <button onClick={onClose}>Close</button>
      </div>
      {tab === 'driver' ? <CharacterLocker save={save} onChange={onChange} /> : (
        <div className="row">
          {SKINS.map((s) => {
            const locked = !!s.needs && !save.medals.includes(s.needs);
            return (
              <button key={s.id} disabled={locked} className={`skin ${save.skin === s.id ? 'on' : ''}`} onClick={() => onChange({ ...save, skin: s.id })}>
                <i style={{ background: `#${s.color.toString(16).padStart(6, '0')}` }} />
                {locked ? `${s.needs} medal` : s.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
