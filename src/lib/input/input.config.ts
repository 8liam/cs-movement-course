export const MOVE_ACTIONS = ['forward', 'back', 'left', 'right', 'jump', 'duck', 'walk'] as const;
export type MoveAction = (typeof MOVE_ACTIONS)[number];

/** Physical keys, so WASD stays in place on every keyboard layout. */
export const MOVE_KEYS: Readonly<Record<string, MoveAction>> = {
  KeyW: 'forward',
  KeyS: 'back',
  KeyA: 'left',
  KeyD: 'right',
  ArrowUp: 'forward',
  ArrowDown: 'back',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  Space: 'jump',
  KeyC: 'duck',
  ControlLeft: 'duck',
  ControlRight: 'duck',
  MetaLeft: 'duck',
  MetaRight: 'duck',
  ShiftLeft: 'walk',
};

/** Outside Chromium, browsers on macOS never report the release of a letter let go while Cmd is down. */
export const COMMAND_KEYS: readonly string[] = ['MetaLeft', 'MetaRight'];

export const RESET_KEY = 'KeyR';
export const MENU_KEY = 'Escape';
/** Watches the best run, and stops watching. */
export const WATCH_KEY = 'KeyV';
/** Shows the strafe trainer, and hides it. */
export const TRAINER_KEY = 'KeyG';
/** Sends the run that was just finished to the leaderboard. */
export const SEND_KEYS: readonly string[] = ['Enter', 'NumpadEnter'];
/** For rooms with checkpoints. */
export const CHECKPOINT_KEY = 'Digit1';
export const TELEPORT_KEY = 'Digit2';

/** With Ctrl or Cmd these close the tab or the browser, or open a new one. No page can stop that by itself. */
const COSTLY_KEYS: readonly string[] = ['KeyQ', 'KeyT', 'KeyN'];
/** Taken from the browser while playing in fullscreen. Holding Esc still leaves fullscreen. */
export const GUARDED_KEYS: readonly string[] = [
  ...Object.keys(MOVE_KEYS),
  RESET_KEY,
  MENU_KEY,
  WATCH_KEY,
  TRAINER_KEY,
  ...SEND_KEYS,
  CHECKPOINT_KEY,
  TELEPORT_KEY,
  ...COSTLY_KEYS,
];

/**
 * Some browsers report a bogus jump of the pointer once in a while under
 * pointer lock. A real hand does not go from slow to this fast in one event.
 */
export const MOUSE_SPIKE_COUNTS = 350;
export const MOUSE_SPIKE_RATIO = 8;
export const MOUSE_SPIKE_SLACK = 100;
