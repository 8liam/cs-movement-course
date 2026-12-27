/** Units for each second, and how much one notch of the wheel changes it. */
export const FLY_SPEED = { start: 700, least: 40, most: 12_000, step: 1.2, fast: 3 } as const;
/** Degrees for each pixel. */
export const LOOK_SPEED = 0.16;
export const MOST_PITCH = 89;
/** Horizontal, on a 4:3 picture, as in the game. */
export const EDITOR_FOV = 90;

/** Of the way to what is under the pointer, for each notch of the wheel. */
export const DOLLY = { part: 0.18, least: 16, most: 600, without: 600 } as const;
/** Units from the top of a flat view to its bottom. */
export const FLAT_HEIGHT = { start: 1600, least: 16, most: 140_000, step: 1.18 } as const;

/** How much room there is around something that the camera is put in front of. */
export const FOCUS_ROOM = { free: 1.5, flat: 1.4, least: 96 } as const;
/** How far in front of the camera a new part goes when there is nothing. */
export const REACH = { least: 128, usual: 384, most: 6000 } as const;

/** Everything is looked at from above, or the walls around a map would be all there is to see. */
export const OVERVIEW_PITCH = -50;
/** How far a camera stays in front of a wall that it can not go through. */
export const SIGHT_ROOM = 24;
/** Where the camera of a new map stands from its spawn: back, aside and up, and how it looks down. */
export const FIRST_LOOK = { eyes: 64, back: 420, aside: 260, up: 300, pitch: -26, yaw: 26 } as const;
/** What counts as in view: pixels from the edge of the picture, and how much of its width or height it takes at least. */
export const IN_VIEW = { edge: 16, least: 0.2 } as const;
