import type { MapZone } from '../map-file/map-file.types';

/** Red, green and blue, each from 0 to 255. */
export type Colour = readonly [red: number, green: number, blue: number];

/** The one for what is selected is the blue of the game. */
export const COLOURS = {
  selected: [21, 88, 207],
  hover: [90, 150, 245],
  spawn: [0, 122, 200],
  sign: [90, 100, 120],
  fall: [214, 56, 58],
  /** What changes the shape of one part: the numbers of a ramp, corners, a hole. */
  shape: [170, 24, 132],
  ink: [13, 27, 46],
  paper: [255, 255, 255],
  axes: [[205, 50, 52], [38, 140, 62], [40, 104, 222]],
  zones: {
    start: [22, 150, 82],
    stage: [200, 130, 0],
    finish: [122, 63, 214],
    reset: [214, 56, 58],
  } satisfies Record<MapZone['type'], Colour>,
} as const satisfies { readonly axes: readonly Colour[]; readonly zones: Readonly<Record<string, Colour>> } & Readonly<Record<string, unknown>>;

/** How much of what is behind it a spawn covers, from 0 to 1. */
export const COVER = { spawn: 0.25 } as const;
/** How strongly a zone dyes what is behind it, from 0 to 1. Any number of them dyes no more than one does. */
export const TINT = { zone: 0.2, selected: 0.4, fall: 0.1 } as const;

export const ZONE_NAMES = { start: 'Start', stage: 'Stage', finish: 'Finish', reset: 'Reset' } as const satisfies Record<MapZone['type'], string>;

/** All in pixels. */
export const HANDLE = {
  /** The pointer grabs a handle from this far away. */
  reach: 9,
  /** From a side of the box to the arrow, and the length of the arrow. */
  arrowGap: 20,
  arrowLength: 40,
  arrowHead: 11,
  /** The squares that move along two axes, from the middle. */
  planeFrom: 14,
  planeTo: 30,
  /** The squares that pull a side. */
  dot: 5,
  /** A side closer to the middle than this has no handle: it would lie on the others. */
  leastSide: 24,
  ring: 78,
  /** Arrows of a large box begin no further from its middle than this part of the picture. */
  mostSide: 0.3,
} as const;
export const HANDLE_RANK = { side: 4, corner: 5, arrow: 3, plane: 2, ring: 1 } as const;
export const RING_CORNERS = 64;
/** Seen flatter than this the ground is a line, and nobody can tell how far something on it turns. */
export const LEAST_SLOPE = 0.12;
/** Degrees. */
export const TURN_STEP = 15;
export const QUARTER = 90;

/** Pixels the mouse has to move before a click is a drag. */
export const DRAG_START = 4;
/** Clicks closer than this to each other are in the same place. */
export const SAME_SPOT = 3;
/** A line of sight that meets a plane further away than this runs along it. */
export const MOST_REACH = 100_000;

export const GRID_LINES = {
  /** Lines closer than this, in pixels, are left out. */
  least: 7,
  /** Every so many lines one is stronger. */
  strongEvery: 8,
  weak: 0.1,
  strong: 0.24,
  middle: 0.55,
} as const;

/** Names further away than this many units are left out, unless what they name is selected. */
export const NAME_REACH = 7000;
/** More names than this are not written, so that a map with hundreds of zones stays quick. */
export const MOST_NAMES = 40;
export const PEN_FONT = "600 14px 'Barlow Condensed', 'Arial Narrow', sans-serif";

export const TOOL_TEXT = {
  select: 'Select',
  selectHint: 'Click to select, drag to select several. Hold the right mouse button to look around.',
  selectedHint: 'Drag it to move it. Alt turns snapping off, arrow keys nudge it.',
  boxHint: 'Everything that is wholly inside is selected.',
  moveAxis: (axis: string) => `Move along ${axis}. Alt: no snapping.`,
  movePlane: (axes: string) => `Move along ${axes}. Alt: no snapping.`,
  size: 'Pull this side. Alt: no snapping.',
  turn: `Turn in steps of ${TURN_STEP} degrees. Alt: any angle.`,
  turnZones: 'Turn by quarters. Zones always lie along the axes.',
} as const;
export const AXIS_LETTERS = ['X', 'Y', 'Z'] as const;
/** What undo calls it. */
export const STEP_NAMES = { move: 'Move', size: 'Size', turn: 'Turn', add: (name: string) => `Add ${name}`, addText: 'Add text' } as const;
/** How far the sheet at the fall height reaches past the map. */
export const FALL_REACH = 512;
/** Milliseconds a message stays. */
export const SAY_MS = 5000;
/** The lines of what is selected and under the pointer, in pixels. */
export const OUTLINE = { selected: 2, hover: 2, locked: 0.45 } as const;
/** Things that are not in the map yet. Of very many only some are filled. */
export const GHOST = { cover: 0.16, width: 1.5, dash: [7, 4], mostFilled: 40 } as const;
/** From the feet of a spawn to the tip of its arrow, in units. */
export const LOOK_ARROW = { length: 56, head: 14, height: 36 } as const;
/** The dashes between a stage and its spawn, in pixels. */
export const BELONG_DASH: readonly number[] = [6, 5];
export const SELECT_TOOL = 'select';
/** The id of the tool that draws one kind of zone begins with this. */
export const ZONE_TOOL = 'zone-';
export const TEXT_TOOL = 'text';

/** The ray of a flat view begins this far in front of the map, so that everything is behind its start. */
export const FLAT_START = 131_072;
/** Closer to the edge of the window than this while looking around, the pointer is held so that it can go on. */
export const EDGE_PIXELS = 24;
export const FLY_KEYS = {
  KeyW: ['ahead', 1],
  KeyS: ['ahead', -1],
  KeyD: ['right', 1],
  KeyA: ['right', -1],
  KeyE: ['up', 1],
  KeyQ: ['up', -1],
} as const satisfies Readonly<Record<string, readonly [axis: 'ahead' | 'right' | 'up', way: 1 | -1]>>;
export const FAST_KEYS: readonly string[] = ['ShiftLeft', 'ShiftRight'];
/** Seconds that one frame counts at most, so that a slow one is no leap. */
export const LONGEST_FRAME = 0.05;
export const MOUSE_BUTTONS = { left: 0, middle: 1, right: 2 } as const;
/** Pixels of scrolling that are one notch of a wheel. A trackpad sends less, more often. */
export const NOTCH = 100;
export const MOST_NOTCHES = 3;
/** From the pointer to the last line of the note beside it. */
export const NOTE_ABOVE = 24;
/** From the top of a thing to its name. */
export const NAME_ABOVE = 14;

export const VIEW_NOTES = {
  look: 'WASD to fly, Q down, E up, Shift faster. The wheel changes the speed.',
  pan: 'Move the mouse to push the picture along.',
  speed: (speed: number) => `Speed ${speed}`,
  fall: (height: string) => `Fallen below ${height}`,
} as const;
