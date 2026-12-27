import { DEFAULT_LOOK, deliveryCoins, sanitizeLook, type DriverLook, type Wallet } from '../data/CharacterCatalog';

export interface SaveData extends Wallet {
  look: DriverLook;
  difficulty?: number;
  bestTime: number | null; bestIntegrity: number; medals: string[]; skin: string;
  sensitivity: number; tilt: boolean; name: string; server: string;
}
export const SKINS = [
  { id: 'rust', label: 'Rust Red', color: 0xc8442c, needs: null },
  { id: 'hazard', label: 'Hazard Yellow', color: 0xf2b81d, needs: 'bronze' },
  { id: 'alien', label: 'Alien Green', color: 0x37c871, needs: 'silver' },
  { id: 'void', label: 'Void Purple', color: 0x7a4ce0, needs: 'gold' },
];
const KEY = 'doomsday-delivery';
const DEFAULTS: SaveData = { bestTime: null, bestIntegrity: 0, medals: [], skin: 'rust', sensitivity: 1, tilt: false, name: 'Driver', server: 'http://192.168.1.10:3001', coins: 0, owned: [], hardcoreDone: false, look: DEFAULT_LOOK };

export function load(): SaveData {
  try {
    const data = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
    return { ...data, look: sanitizeLook(data.look), coins: Math.max(0, Number(data.coins) || 0), owned: Array.isArray(data.owned) ? data.owned : [] };
  } catch { return { ...DEFAULTS }; }
}
export function store(data: SaveData) {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* storage unavailable */ }
}

/** Delivery pay, plus the Hardcore unlock. */
export const payDelivery = (data: SaveData, difficulty: number): SaveData =>
  ({ ...data, coins: data.coins + deliveryCoins(difficulty), hardcoreDone: data.hardcoreDone || difficulty === 2 });

export function recordDelivery(data: SaveData, time: number, integrity: number) {
  const earned = ['bronze'];
  if (time <= 1320 && integrity >= 60) earned.push('silver');
  if (time <= 1020 && integrity >= 85) earned.push('gold');
  const fresh = earned.filter((m) => !data.medals.includes(m));
  const next: SaveData = {
    ...data,
    medals: [...data.medals, ...fresh],
    bestTime: data.bestTime === null ? time : Math.min(data.bestTime, time),
    bestIntegrity: Math.max(data.bestIntegrity, integrity),
  };
  store(next);
  return { data: next, fresh };
}
