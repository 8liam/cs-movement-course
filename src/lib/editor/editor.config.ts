/** Steps of the grid, in units. All of them are exact in binary, so what lies on the grid has no rest. */
export const GRID_SIZES = [0.125, 0.25, 0.5, 1, 2, 4, 8, 16, 32, 64, 128, 256] as const;
export const DEFAULT_GRID = 16;

/** Numbers that come out of a turn or a free drag are cut to this many decimals. */
export const TIDY_PLACES = 3;
/** Steepness and fall are small numbers, so they keep one more. */
export const SLOPE_PLACES = 4;
/** Sums of numbers with more decimals than this are left as they come out. */
export const MOST_PLACES = 8;
/** What divides into this many parts of a unit adds up without a rest. */
export const EXACT_PARTS = 1024;

/** Steps that can be undone. */
export const HISTORY_LIMIT = 500;

/** The spawn has no id in the file. No id can have this sign in it. The spawn of a stage is this and the id of the stage. */
export const SPAWN_MARK = '@';

/** The map begins with stage 1, so the first stage in the file is the second. */
export const FIRST_STAGE = 2;
export const THING_NAMES = {
  spawn: 'Spawn',
  spawnOf: (id: string) => `Spawn of ${id}`,
  stageSpawn: (number: number) => `Spawn of stage ${number}`,
  stage: (number: number, name: string | undefined) => (name === undefined ? `Stage ${number}` : `Stage ${number}: ${name}`),
} as const;

/** A player around a spawn. */
export const SPAWN_BOX = { halfWidth: 16, height: 72 } as const;
/** A sign as something that can be clicked: its thickness, and how wide a letter is against its height. */
export const SIGN_BOX = { thickness: 4, letter: 0.45, line: 1.05 } as const;

/** Says that some text is something copied in this editor. */
export const CLIPBOARD_FORMAT = 'cs-movement-course';
export const CLIPBOARD_VERSION = 1;

export const EDITOR_TEXT = {
  notCopied: 'What you copied is not from this editor, so it can not be pasted.',
  nothingCopied: 'There is nothing in what you copied.',
  tooMany: (list: string, most: number) => `A map can have at most ${most} ${list}.`,
  tooManySolids: (most: number) => `A map can be made of at most ${most} pieces, counting each step and each part of a bend.`,
  tooFar: 'This reaches too far out. Everything has to stay within 65536 units of the middle of the map.',
  noShape: 'These numbers give no solid shape. Make it thicker or less bent.',
  sameId: (id: string) => `The id "${id}" is taken. Each one can be used once.`,
  locked: 'It is locked. Unlock it in the list to change it.',
  notNumber: 'This has to be a number.',
} as const;
