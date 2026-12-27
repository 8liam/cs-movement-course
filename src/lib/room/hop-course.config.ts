/** Room between the course and the walls of the hall. */
export const HALL = { around: 360, above: 460, below: 700 } as const;
/** Feet this far under everything of a stage have fallen. */
export const FALL_ROOM = 160;
/** Kill height over the bottom of the hall. */
export const KILL_ROOM = 160;
export const MIST = { top: 420, bottom: 120 } as const;
export const ZONE_HEIGHT = 128;
/** Flying over the pad of a stage counts, this far around it and this high. */
export const TRIGGER = { around: 24, height: 160 } as const;
export const SIGN = { start: 32, pad: 18, finish: 24 } as const;
/** How far behind the front edge of a pad a stage begins, as part of its length. */
export const SPAWN_BACK = 0.25;
