export const CHALLENGES = [
  { name: 'Classic', hint: 'Just deliver it.' },
  { name: 'Alien Scan', hint: 'Stop when the UFO scans, or your bomb suffers.' },
  { name: 'Meltdown', hint: 'The bomb decays. Grab donuts.' },
  { name: 'Blackout', hint: 'You can barely see the road.' },
];
/** Every 25 s: 3 s of warning, then a 4 s scan. */
export const scanPhase = (clock: number): '' | 'warn' | 'on' => {
  const t = clock % 25;
  return clock < 0 || t < 18 ? '' : t < 21 ? 'warn' : 'on';
};
