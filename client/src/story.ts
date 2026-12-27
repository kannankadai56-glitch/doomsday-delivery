/** Intro cutscene, the driver's face and Bomb mama's voice. No framework, no asset files. */
import { Sfx } from './game/effects';

export const DRIVER = `<svg viewBox="0 0 100 100" class="face" role="img" aria-label="Driver Anna"><circle cx="50" cy="50" r="48" fill="#ffd21f"/><path d="M18 100c4-24 60-24 64 0z" fill="#b7791f"/><ellipse cx="50" cy="52" rx="27" ry="31" fill="#b9744a"/><path d="M22 42C18 8 78 4 79 42c-12-16-24-6-57 0z" fill="#17100c"/><path d="M32 43q8-6 14 0M54 43q8-6 14 0" stroke="#17100c" stroke-width="3" fill="none"/><circle cx="39" cy="50" r="3.5"/><circle cx="61" cy="50" r="3.5"/><path d="M50 52l-4 12h8" stroke="#8a4f30" stroke-width="2" fill="none"/><path d="M50 67c-8-7-20-2-24 6 9-2 16 3 24-2 8 5 15 0 24 2-4-8-16-13-24-6z" fill="#17100c"/><path d="M41 76q9 6 18 0" stroke="#fff" stroke-width="3" fill="none"/><path d="M24 84q26 14 52 0l4 9q-30 14-60 0z" fill="#e8462f"/></svg>`;

const BOMB = `<svg viewBox="0 0 100 100" class="face"><rect x="14" y="26" width="72" height="58" rx="29" fill="#48505c"/><path d="M50 26q0-16 18-14" stroke="#c9a27e" stroke-width="4" fill="none"/><circle cx="70" cy="12" r="6" fill="#ff7a1a"/><circle cx="38" cy="50" r="8" fill="#fff"/><circle cx="62" cy="50" r="8" fill="#fff"/><circle cx="40" cy="51" r="4"/><circle cx="60" cy="51" r="4"/><path d="M38 68q12-9 24 0" stroke="#6dffb0" stroke-width="4" fill="none"/></svg>`;
const UFO = `<svg viewBox="0 0 100 100" class="face"><path d="M35 50l-18 46h66L65 50z" fill="#4dff88" opacity=".35"/><ellipse cx="50" cy="46" rx="44" ry="13" fill="#c9d0e4"/><path d="M32 40a18 20 0 0136 0z" fill="#4dff88"/></svg>`;

let sfx: Sfx | undefined;
const audio = () => { sfx ??= new Sfx(); sfx.unlock(); return sfx; };
let voiceCtx: AudioContext | undefined;
let muted = false;
try { muted = localStorage.getItem('dd-bomb-muted') === '1'; } catch { /* storage blocked */ }

export const bombMuted = () => muted;
export function setBombMuted(value: boolean) {
  muted = value;
  try { localStorage.setItem('dd-bomb-muted', value ? '1' : '0'); } catch { /* storage blocked */ }
  if (value && 'speechSynthesis' in window) speechSynthesis.cancel();
}

/** A calm device voice; where there is none (Android WebView), two soft notes under the speech bubble. */
export function speak(text: string) {
  if (muted) return;
  if ('speechSynthesis' in window && speechSynthesis.getVoices().length) {
    if (speechSynthesis.speaking) return; // never chop a sentence halfway
    const u = new SpeechSynthesisUtterance(text);
    const v = speechSynthesis.getVoices();
    // The lines are Tamil in English letters, which an Indian English voice reads far better than a Tamil one.
    u.voice = v.find((x) => x.lang === 'en-IN') ?? v.find((x) => x.lang.startsWith('en')) ?? null;
    u.pitch = 1.05;
    u.rate = 0.98;
    u.volume = 0.8;
    speechSynthesis.speak(u);
    return;
  }
  const c = (voiceCtx ??= new AudioContext());
  void c.resume();
  [330, 392].forEach((freq, i) => {
    const o = c.createOscillator(), g = c.createGain(), at = c.currentTime + i * 0.11;
    o.type = 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.05, at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.1);
    o.connect(g).connect(c.destination);
    o.start(at);
    o.stop(at + 0.11);
  });
}
if (typeof window !== 'undefined' && 'speechSynthesis' in window) speechSynthesis.getVoices(); // starts loading voices

interface Scene { art: string; who: string; text: string; boom?: boolean }

const INTRO: Scene[] = [
  { art: UFO, who: 'Alien customer', text: 'One nuclear bomb, please. Deliver before Pongal. Ten lakh, cash on delivery. NO QUESTIONS.' },
  { art: DRIVER, who: 'Driver Anna', text: 'Lorry EMI three months pending. Amma keeps asking about the house. Order accepted!' },
  { art: BOMB, who: 'Bomb mama', text: 'Dei! Enna kekkaama yen da order eduthe?' },
  { art: DRIVER, who: 'Driver Anna', text: 'Sorry mama. Just drop you and come back.' },
  { art: BOMB, who: 'Bomb mama', text: 'That voice on the phone... enga-yo kettirukken. I know that alien.' },
  { art: UFO, who: 'Alien customer', text: 'Driver! If she asks, you do NOT know my name. And do not let her sleep.' },
  { art: DRIVER, who: 'Driver Anna', text: 'City, forest, desert, mountain, alien base. What can go wrong?' },
  { art: BOMB, who: 'Bomb mama', text: 'Oru speed breaker podhum... DUMEEL!', boom: true },
];

export const ENDING: Scene[] = [
  { art: UFO, who: 'Alien customer', text: 'Is the package safe? ...Why is it looking at me like that?' },
  { art: BOMB, who: 'Bomb mama', text: 'KUTTY! Three hundred years! Oru phone call illa!' },
  { art: UFO, who: 'Alien customer', text: 'Amma... I was busy. Conquering and all.' },
  { art: DRIVER, who: 'Driver Anna', text: 'Wait. The bomb is your AMMA?' },
  { art: BOMB, who: 'Bomb mama', text: 'Pay the boy. Extra tip. Then sit, we will talk about your marriage.' },
  { art: UFO, who: 'Alien customer', text: 'Driver... one return order, please. Urgent. I will pay double.', boom: true },
];

export function playStory(done: () => void, scenes: Scene[] = INTRO, last = 'Drive!') {
  const el = document.createElement('div');
  el.className = 'story';
  document.body.append(el);
  let i = -1;
  const end = () => { el.remove(); if ('speechSynthesis' in window) speechSynthesis.cancel(); done(); };
  const next = () => {
    const s = scenes[++i];
    if (!s) return end();
    el.innerHTML = `<div class="scene ${s.boom ? 'shake' : ''}">${s.art}<b>${s.who}</b><p>${s.text}</p></div><div><button class="next">${i === scenes.length - 1 ? last : 'Next'}</button> <button class="skip">Skip story</button></div>`;
    el.querySelector<HTMLButtonElement>('.next')!.onclick = next;
    el.querySelector<HTMLButtonElement>('.skip')!.onclick = end;
    const a = audio();
    if (s.boom) a.boom(); else a.pickup();
    speak(s.text);
  };
  next();
}
