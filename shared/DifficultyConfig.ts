export const DIFFICULTY = [
  { name: 'Easy', checkpoints: [1800, 3600, 5400, 7200, 9000, 10800, 12600], repair: 1.2, fragility: 0.35, rollback: 0.5, boulder: 0.7, mult: 1 },
  { name: 'Medium', checkpoints: [2400, 4800, 7200, 9600, 12000], repair: 1, fragility: 0.6, rollback: 1, boulder: 1, mult: 2 },
  { name: 'Hardcore', checkpoints: [] as number[], repair: 0.9, fragility: 1, rollback: 1.6, boulder: 1.4, mult: 4 },
];
