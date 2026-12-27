export type Mode = 'solo' | 'coop' | 'versus';

export interface Input {
  steer: number;    // -1 (left) .. 1 (right)
  throttle: number; // 0..1, derived from microphone volume
  prank?: boolean;
  clamp?: boolean;
  brake: boolean;   // "STOP" latch
  mic: number;      // 0..1 meter level, for other players' HUDs
}

export const NO_INPUT: Input = { steer: 0, throttle: 0, brake: false, mic: 0 };

export interface TruckState {
  s: number; d: number;          // distance along road, offset from centre (+ = right)
  v: number; lv: number;         // forward and lateral velocity, m/s
  roll: number; rollV: number;   // bomb sway (side to side)
  pitch: number; pitchV: number; // bomb sway (fore/aft)
  integrity: number;             // 100..0
  checkpoint: number;
  boom: number;                  // seconds left of mushroom cloud, 0 = alive
  invuln: number; slick: number;
  braking: boolean;
  diff: number; clamp: number; cool: number; chal: number; prankCool: number; seed: number; near: number;
  finished: boolean; time: number;
  explosions: number;
  lastHit: number;               // bumps on every jolt, drives shake/sfx
  hit: number[];                 // hazard ids already struck
}

import type { DriverLook } from '../client/src/data/CharacterCatalog';

export interface PlayerInfo { id: string; name: string; slot: number; look: DriverLook }
export interface RoomInfo {
  code: string; mode: 'coop' | 'versus'; hostId: string; difficulty: number; challenge: number;
  phase: 'lobby' | 'racing' | 'results'; players: PlayerInfo[];
}
export interface Snapshot {
  t: number; // race clock in seconds, negative during countdown
  trucks: (TruckState & { id: string; steer: number; mic: number })[];
}
export interface Result { id: string; name: string; time: number; integrity: number; explosions: number; score: number; finished: boolean }

export const SIM_HZ = 60;
export const NET_HZ = 20;
