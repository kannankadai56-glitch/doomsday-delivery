export const BIOME_LEN = 2880;
// grip: steering response. bounce: how hard speed bumps kick. props: [shape, colour]
export const BIOMES = [
  { name: 'City', sky: 0xa9c4d8, ground: 0x8c877c, grip: 1, bounce: 1, props: [['tower', 0x8793a8], ['tower', 0xc9a27e]], line: 'Chapter 1: City. Signal-u yellow, yaarum nikka maattaanga. Andha alien voice... yaaru adhu?' },
  { name: 'Forest', sky: 0x9fd3b0, ground: 0x46602f, grip: 0.85, bounce: 1.2, props: [['cone', 0x24502c], ['lolly', 0x4d8a3a]], line: 'Chapter 2: Kaadu. En paiyan-um ippadi dhaan kaattukku odi ponaan...' },
  { name: 'Desert', sky: 0xf2a36b, ground: 0xc4a070, grip: 1, bounce: 1, props: [['post', 0x3f7d3a], ['rock', 0xb57a45]], line: 'Chapter 3: Desert. Avan sonnaan, vaanathula oru kada poduven-nu. Manal dhaan micham.' },
  { name: 'Mountain', sky: 0xcfe6ff, ground: 0x7d7a76, grip: 0.8, bounce: 1.2, props: [['rock', 0x6d6470], ['cone', 0xe8f2ff]], line: 'Chapter 4: Malai. Ten lakh kudukkura alien... enakku doubt-u confirm aagudhu.' },
  { name: 'Alien Base', sky: 0x0b0d22, ground: 0x2b2448, grip: 0.7, bounce: 1.6, props: [['post', 0x4dff88], ['lolly', 0xb36bff]], line: 'Final chapter: Alien Base. Dei, indha veedu enakku theriyum!' },
] as const;
export const biomeIndex = (s: number) => Math.max(0, Math.min(BIOMES.length - 1, Math.floor(s / BIOME_LEN)));
export const biomeAt = (s: number) => BIOMES[biomeIndex(s)];
