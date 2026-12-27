/** w: half width, len: length, v: m/s, share: spawn weight, hill: allowed on the mountain, horn: [Hz, seconds, beeps] */
export const VEHICLES = [
  { kind: 'auto', w: 0.8, len: 2.6, h: 1.8, v: 9, mass: 0.8, color: 0xf7c600, share: 25, hill: false, horn: [520, 0.18, 1] },
  { kind: 'bus', w: 1.4, len: 10, h: 3.2, v: 7, mass: 2, color: 0xc62828, share: 10, hill: false, horn: [150, 0.7, 1] },
  { kind: 'bike', w: 0.35, len: 1.8, h: 1.4, v: 13, mass: 0.5, color: 0x222831, share: 25, hill: false, horn: [950, 0.07, 2] },
  { kind: 'car', w: 0.9, len: 4, h: 1.5, v: 12, mass: 1, color: 0xf5f5f5, share: 22, hill: false, horn: [420, 0.25, 1] },
  { kind: 'lorry', w: 1.35, len: 8, h: 3, v: 5, mass: 2.2, color: 0x2e7d32, share: 10, hill: true, horn: [120, 0.9, 1] },
  { kind: 'jeep', w: 0.95, len: 3.8, h: 1.9, v: 8, mass: 1.1, color: 0x6d7b4a, share: 8, hill: true, horn: [360, 0.25, 1] },
];
// Easy, Medium, Hardcore. perKm is for the highway; lanePeriod is seconds between lane decisions.
export const TRAFFIC = [
  { perKm: 8, lanePeriod: 14, drift: 0.1, stopEvery: 0, damage: 0.4 },
  { perKm: 18, lanePeriod: 8, drift: 0.35, stopEvery: 40, damage: 1 },
  { perKm: 30, lanePeriod: 5, drift: 0.6, stopEvery: 18, damage: 1.8 },
];
/** Share of highway traffic left in each zone. */
export const ZONE_DENSITY = [1, 0.45, 0.08];
