export const SIZES = { small: { width: 1280, height: 720 }, usual: { width: 1440, height: 860 }, large: { width: 1920, height: 1080 } } as const;
/** Pixels: from how far a handle is grabbed, and between two places that are tried. */
export const GRIP = { reach: 8, step: 2 } as const;
/** Milliseconds until something has to be there. */
export const PAGE_TIMEOUT = 15_000;
export const PLAY_TIMEOUT = 8_000;
/** Until the player is over the first blocks, for each of the tries. */
export const HOPS_TIMEOUT = 4_000;
export const PLAY_TRIES = 5;
/** Where the pictures go, unless another folder is named on the command line. */
export const SHOTS_FOLDER = 'course-editor-tour';
/** A graphics card where there is one. */
export const BROWSER_ARGS = ['--enable-gpu', '--ignore-gpu-blocklist'];
/** Has a real mouse to lock, which the small headless one has not. */
export const CHANNEL = 'chromium';

/**
 * The course that is built: a hop apart, as a player goes who runs with W and then holds Space. The first hop
 * is in the map already.
 */
export const HOPS = [-549, -732, -915, -1098] as const;
/** The first jump is here, close to the end of the first floor. */
export const JUMP_AT = -100;
export const HOP_X = -64;
/** How the finish gets behind them. */
export const FINISH_BY = -650;

export const DRAG = { map: '1000', seconds: 4, steps: 240 } as const;

/** Whether a browser can lock the mouse is tried with a click here, and for this many milliseconds. */
export const LOCK_SPOT = 5;
export const LOCK_WAIT = 2000;

/** The three maps that are made from nothing. Places are the lowest corner of a part, as in the file. */
export const SMALL_BHOP = {
  title: 'Tour hops',
  id: 'tour-hops',
  blocks: [[-64, -16, -549], [-64, -16, -732]],
  /** The finish goes behind them. */
  finishBy: -300,
  /** Corners of what is drawn on the first of the two, a bit inside of its edges. */
  stage: { from: [-55, 0, -430], to: [55, 0, -540] },
  sign: 'GO GO',
  signAt: [0, 0, -60],
} as const;
export const SMALL_SURF = {
  title: 'Tour slide',
  id: 'tour-slide',
  length: 1300,
  /** In the middle of the floor under the end of the ramp. */
  finishAt: [128, -1000, -2150],
  slideAt: -160,
  reset: { from: [-500, -1000, -1400], to: [700, -1000, -1200] },
} as const;
export const SMALL_KZ = {
  title: 'Tour climb',
  id: 'tour-climb',
  block: [-48, 48, -496],
  finishBy: { y: 48, z: -144 },
  /** On the front of the first step. */
  signAt: [0, 36, -200],
  sign: 'UP',
  /** Each jump: where, and the height that is stood on after it. */
  jumps: [{ at: -100, to: 48 }, { at: -300, to: 96 }, { at: -468, to: 144 }],
} as const;
/** Milliseconds for the graphics to go or to come back. */
export const GRAPHICS_WAIT = 600;
