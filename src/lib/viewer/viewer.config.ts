/** Ticks between two snapshots of a run. A jump plays at most so many. */
export const SNAPSHOT_TICKS = 128;
/** Ticks that are played before the clock is looked at, while a run is made ready. */
export const PREPARE_TICKS = 64;
/** Milliseconds of a frame that making a run ready may take, so that the page still answers. */
export const PREPARE_MS = 10;
/** Seconds in front of the start of the clock. Some people stand there for a long time. */
export const LEAD_SECONDS = 1;

export const SPEEDS = [0.5, 1, 2] as const;
export type Speed = (typeof SPEEDS)[number];

/** Characters of a link. Some chat apps cut off what is longer. */
export const LONGEST_LINK = 2000;

/** Seconds that an arrow key moves on the bar. */
export const STEP_SECONDS = 1;
export const STEP_SECONDS_LARGE = 5;

/** A phone has more pixels than anybody sees in a moving picture, and each one costs heat. */
export const PHONE_PIXEL_RATIO = 1.5;
/** Field of view as the game has it. A tall screen gets a wider one, so that the sides are not cut off. */
export const EYE_FOV = 90;
/** The least degrees from left to right. */
export const LEAST_WIDTH_FOV = 58;
/** And the most from top to bottom that this may lead to. */
export const MOST_HEIGHT_FOV = 96;

/** The camera behind a player. Units, and shares of the way in a second. */
export const FOLLOW = {
  distance: 190,
  /** Over the feet. */
  height: 72,
  /** Looks down by this much, and follows a part of what the player looks up and down. */
  pitch: -14,
  pitchShare: 0.35,
  pitchRange: [-60, 30],
  /** Looks lower still, so that the player is over the controls and not behind them. */
  tilt: -8,
  turnRate: 5,
  /** Half of the box that must fit between the player and the camera. */
  hull: 8,
  gap: 6,
} as const;

/** The slow flight around a map without a run. */
export const ORBIT = {
  yaw: 30,
  pitch: -32,
  /** Degrees in a second. */
  speed: 5,
  /** Seconds. */
  longestFrame: 0.1,
  /** Degrees for a finger that goes across the whole screen. */
  drag: 180,
  fov: 70,
  /** Shares of the picture that stay free. The controls are over the lower part. */
  margins: { left: 0.05, right: 0.05, top: 0.16, bottom: 0.24 },
} as const;
