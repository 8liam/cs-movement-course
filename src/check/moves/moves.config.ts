import { GRAVITY } from '@unsurf/cs-movement';
import type { Prestrafe } from '../../lib/room/room.types';

/** How high the feet of a plain jump get, and the speed upward that goes with it. */
const JUMP_TOP = 54.7;
export const JUMP_SPEED = Math.sqrt(2 * GRAVITY * JUMP_TOP);
/** How high a jump gets with the legs up, and what the legs are of that. */
export const HIGHEST_JUMP = 66;
export const TUCK_GAIN = HIGHEST_JUMP - JUMP_TOP;
/** Fastest a runner gets without a hop, for a guess at what can be reached. */
export const RUNNER = 276;

/** Where one long turn on the ground beats running in a bend. */
export const TURNS_ARE_FASTER: Readonly<Record<Prestrafe, boolean>> = { off: false, free: false, kzt: true, skz: true };

/** How new moves are made up. Chances go from 0 to 1, lengths are units, times are seconds. */
export const TRIES = {
  /** How often a player on the ground runs up instead of hopping on. */
  run: 0.7,
  /** How often a run ends on the very edge, how far over it, and the steps it is looked for in. */
  edge: { chance: 0.7, over: [-8, 15.5], step: 4 },
  /** How often a run ends near the landing spot and not near the player. */
  runNear: 0.5,
  longestRun: 700,
  /** How often a run bends: with the one long turn of KZTimer and SimpleKZ where it counts, and in the usual way. */
  prestrafe: 0.6,
  lean: 0.5,
  /** How often the best of several spots is taken, and of how many: near ones are easier. */
  near: { chance: 0.75, of: 8 },
  /** Degrees that a flight may bend, and how often each is tried. */
  bends: [22, 22, 22, 45, 60, 90],
  /** Flights that may bend this much are tried as one long turn as well. */
  spinFrom: 70,
  spin: 0.6,
  /** How often a flight aims beside where it should end, to go round something, and how far. */
  around: { chance: 0.2, by: 160 },
  /** When the legs come up: soon after the jump, or in this part of the flight. */
  tuck: { chance: 0.75, early: 0.5, first: 0.05, from: 0.7, to: 0.95 },
  /** Slowest flight to plan for: strafes speed it up. */
  slowest: 250,
  flight: [0.2, 2],
  /** Flights take this part of the time that a fall would. */
  hurry: [0.85, 1.2],
  /** When W goes down again to get hold of a ladder, as part of the flight, and where the view goes. */
  grab: { reach: [0.4, 1], pitch: [-10, 50] },
  /** How often a climber jumps off, and how far the view is off the ladder. */
  climb: { jump: 0.8, yaw: [15, 75], pitch: [5, 75], turn: [0.12, 0.3] },
  /** How often a ride is let go before the end, and in which part of the slope. */
  leave: { chance: 0.5, from: 0.1, to: 0.98 },
  /** How often a ride ends in a swing over the ridge, how long the swing is and how far past the ridge it aims. */
  over: { chance: 0.15, from: 120, to: 700, past: 160 },
  /** Units around a line that something is meant to go through in water. How often it stays near the surface, takes a detour at the start, and holds jump to rise. */
  swim: { spread: 16, above: 12, deepest: 100, under: 20, part: [0.3, 0.95], shallow: 0.5, detour: 0.3, rise: 0.7, turn: [0.1, 0.3] },
  /** How often a player who stands waits for a platform, and how long. How far ahead one looks for the place of a platform. In seconds. */
  wait: { chance: 0.6, seconds: [0.1, 6] },
  ahead: [0.4, 1.8],
  /** How often jump stays down over water. */
  glide: 0.5,
} as const;

/** How sure a guess about the reach of a jump is: full marks up to `sure` of it, none from `never` on. Falls of more than `fall` seconds count less.
 * It looks at so many places on each surface. */
export const REACH = { sure: 0.95, never: 1.35, spare: 24, gain: 40, fall: 0.9, spots: 60, parts: [0, 0.25, 0.5, 0.75, 1] } as const;
