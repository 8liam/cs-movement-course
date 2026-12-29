import type { MoveAction } from '../../lib/input/input.config';
import { seconds } from '../../utils/format';

export const KEY_CAPS: readonly { action: MoveAction; cap: string }[] = [
  { action: 'forward', cap: 'W' },
  { action: 'left', cap: 'A' },
  { action: 'back', cap: 'S' },
  { action: 'right', cap: 'D' },
  { action: 'duck', cap: 'DUCK' },
  { action: 'walk', cap: 'WALK' },
  { action: 'jump', cap: 'JUMP' },
];

export const WATCH_HINT = 'V  WATCH IT';

/** In the start zone after a finish. */
export const RESPAWN_HINT = 'Press R for a new run';

/** The stage that was reached, with the clock at that moment. */
export function stageReached(stage: number, time: number): string {
  return `STAGE ${stage}  ${seconds(time)} s`;
}

/** Pro is a run without a single teleport, and TP is one with some, in a room with checkpoints. */
export const BEST_NAMES = { all: 'BEST', pro: 'PRO', tp: 'TP' } as const;

export const GRAPH = {
  width: 264,
  height: 36,
  /** One sample per tick group, so the graph covers about six seconds. */
  secondsPerSample: 1 / 32,
  /** Drawn as a faint level to compare against. */
  runningSpeed: 250,
  /** The scale never zooms in past this speed. */
  minimumTop: 320,
  headroom: 1.1,
  ink: '#0e3f9c',
  faint: 'rgba(20, 60, 120, 0.3)',
  takeoffDot: 2,
} as const;

/** Redraw interval of the running clock, in seconds. The final time is exact. */
export const CLOCK_INTERVAL = 0.1;
export const STATS_INTERVAL = 0.5;
export const TOAST_MS = 2600;
