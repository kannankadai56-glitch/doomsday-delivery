/** Every wearable, emote, price and unlock rule. Pure data: the client and the server both import it. */

export type Rarity = 'free' | 'common' | 'rare' | 'epic' | 'hardcore';
export type Slot = 'outfit' | 'head' | 'gloves' | 'accessory' | 'hair' | 'skin' | 'emote';

export interface Item { id: string; slot: Slot; name: string; price: number; rarity: Rarity; color: number; pants?: number; trim?: number }

export interface DriverLook {
  outfitId: string; helmetId: string; glovesId: string; accessoryId: string;
  hairId: string; skinTone: string; emoteId: string;
}

export const LOOK_KEY: Record<Slot, keyof DriverLook> = {
  outfit: 'outfitId', head: 'helmetId', gloves: 'glovesId', accessory: 'accessoryId', hair: 'hairId', skin: 'skinTone', emote: 'emoteId',
};

export const SLOT_LABELS: Record<Slot, string> = {
  outfit: 'Outfits', head: 'Headgear', gloves: 'Gloves', accessory: 'Accessories', hair: 'Hair', skin: 'Skin', emote: 'Emotes',
};

export const RARITY: Record<Rarity, { label: string; color: string }> = {
  free: { label: 'Starter', color: '#b9b4c4' },
  common: { label: 'Common', color: '#6dffb0' },
  rare: { label: 'Rare', color: '#5ab4ff' },
  epic: { label: 'Epic', color: '#c98bff' },
  hardcore: { label: 'Hardcore', color: '#ffd21f' },
};

const item = (slot: Slot, id: string, name: string, price: number, rarity: Rarity, color: number, extra: Partial<Item> = {}): Item =>
  ({ slot, id, name, price, rarity, color, ...extra });

export const CATALOG: Item[] = [
  item('outfit', 'tee', 'Classic Driver Tee', 0, 'free', 0xb7791f, { pants: 0x2f3e66 }),
  item('outfit', 'hoodie', 'Chennai Street Hoodie', 400, 'common', 0x7a3fb8, { pants: 0x1f1f27, trim: 0xffd21f }),
  item('outfit', 'vest', 'High-Vis Vest', 600, 'common', 0x3a4a5a, { pants: 0x3b3b42, trim: 0xd8ff1f }),
  item('outfit', 'hazmat', 'Radiation Suit', 1500, 'rare', 0xf2c81d, { pants: 0xf2c81d, trim: 0x55ff88 }),
  item('outfit', 'cyber', 'Alien-Tech Suit', 3000, 'epic', 0x1b2440, { pants: 0x121830, trim: 0x39f5ff }),
  item('outfit', 'armor', 'Golden Survivor Armor', 4000, 'hardcore', 0xd9a514, { pants: 0x6b4d0a, trim: 0xfff0a0 }),

  item('head', 'none', 'Bare head', 0, 'free', 0),
  item('head', 'cap', 'Baseball Cap', 200, 'common', 0xe8462f),
  item('head', 'shades', 'Cooling Shades', 300, 'common', 0x111116),
  item('head', 'racing', 'Racing Helmet', 900, 'rare', 0xd8262c, { trim: 0xffffff }),
  item('head', 'welding', 'Welding Mask', 1000, 'rare', 0x50545e, { trim: 0x102018 }),
  item('head', 'antenna', 'UFO Antenna Band', 1200, 'rare', 0x4dff88),
  item('head', 'visor', 'Neon Visor', 2500, 'epic', 0xff3fd0),

  item('gloves', 'none', 'Bare hands', 0, 'free', 0),
  item('gloves', 'leather', 'Leather Driving Gloves', 250, 'common', 0x5e3a1c),
  item('gloves', 'tuner', 'Fingerless Tuner Gloves', 600, 'rare', 0x15151a),

  item('accessory', 'none', 'Nothing', 0, 'free', 0),
  item('accessory', 'harness', 'Tactical Harness', 800, 'rare', 0x2c3326),
  item('accessory', 'watch', 'Gold Watch', 1500, 'epic', 0xffcc33),

  item('hair', 'crop', 'Short Crop', 0, 'free', 0x17100c),
  item('hair', 'quiff', 'Hero Quiff', 0, 'free', 0x17100c),
  item('hair', 'bald', 'Shiny Head', 0, 'free', 0),
  item('hair', 'curly', 'Curly Top', 200, 'common', 0x24150c),
  item('hair', 'bun', 'Top Bun', 200, 'common', 0x17100c),
  item('hair', 'mohawk', 'Signal Mohawk', 800, 'rare', 0xff4f2a),

  item('skin', 's1', 'Tone 1', 0, 'free', 0xf6d3b3),
  item('skin', 's2', 'Tone 2', 0, 'free', 0xe8b48a),
  item('skin', 's3', 'Tone 3', 0, 'free', 0xcf9165),
  item('skin', 's4', 'Tone 4', 0, 'free', 0xb9744a),
  item('skin', 's5', 'Tone 5', 0, 'free', 0x8d5332),
  item('skin', 's6', 'Tone 6', 0, 'free', 0x5c3420),

  item('emote', 'wave', 'Wave', 0, 'free', 0),
  item('emote', 'fist', 'Fist Pump', 300, 'common', 0),
  item('emote', 'dab', 'Dab', 900, 'rare', 0),
  item('emote', 'salute', 'UFO Salute', 900, 'rare', 0),
  item('emote', 'panic', 'Check Bomb Panic', 2000, 'epic', 0),
];

export const DEFAULT_LOOK: DriverLook = {
  outfitId: 'tee', helmetId: 'none', glovesId: 'none', accessoryId: 'none', hairId: 'crop', skinTone: 's4', emoteId: 'wave',
};

export const itemsIn = (slot: Slot) => CATALOG.filter((i) => i.slot === slot);
export const find = (slot: Slot, id: unknown) => CATALOG.find((i) => i.slot === slot && i.id === id);
export const keyOf = (i: Item) => `${i.slot}:${i.id}`;

/** Unknown or missing ids fall back to the starter item, so bad network or storage data can't break a mesh. */
export function sanitizeLook(raw: unknown): DriverLook {
  const out = { ...DEFAULT_LOOK };
  const src = (raw ?? {}) as Record<string, unknown>;
  for (const slot of Object.keys(LOOK_KEY) as Slot[]) {
    const key = LOOK_KEY[slot];
    if (find(slot, src[key])) out[key] = src[key] as string;
  }
  return out;
}

export interface Wallet { coins: number; owned: string[]; hardcoreDone: boolean }
export type ItemState = 'owned' | 'buyable' | 'poor' | 'hardcore';

export function stateOf(i: Item, w: Wallet): ItemState {
  if (i.price === 0 || w.owned.includes(keyOf(i))) return 'owned';
  if (i.rarity === 'hardcore' && !w.hardcoreDone) return 'hardcore';
  return w.coins >= i.price ? 'buyable' : 'poor';
}

export function purchase<T extends Wallet>(w: T, i: Item): T {
  return stateOf(i, w) === 'buyable' ? { ...w, coins: w.coins - i.price, owned: [...w.owned, keyOf(i)] } : w;
}

export const NEAR_MISS_COINS = 50;
/** Paid on delivery. difficulty: 0 Easy, 1 Medium, 2 Hardcore. */
export const deliveryCoins = (difficulty: number) => [500, 1000, 3000][difficulty] ?? 1000;
