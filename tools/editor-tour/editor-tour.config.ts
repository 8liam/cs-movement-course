export const SIZES = { small: { width: 1280, height: 720 }, large: { width: 1920, height: 1080 } } as const;
/** Pixels: from how far a handle is grabbed, and between two places that are tried. */
export const GRIP = { reach: 8, step: 2 } as const;
/** Milliseconds until something has to be there. */
export const PAGE_TIMEOUT = 15_000;
export const PLAY_TIMEOUT = 8_000;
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
