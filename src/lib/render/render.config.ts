/**
 * The look: a white card model standing in mist. Structure is pale. Anything
 * dark does something: surf faces, ladders, finish pads. Water is blue, and so is
 * what takes a player somewhere else.
 * All values are display greys from 0 (black) to 1 (white).
 */
export const GREY = {
  horizon: 0.9,
  zenith: 0.7,
  ink: 0.1,
  paper: 0.96,
} as const;

/** The one colour, as red, green and blue. */
export const ACCENT = [0.082, 0.345, 0.812] as const;

/**
 * Water from above and seen flat, and the lines on it. Below its surface the
 * distance ends in `fog`, and everything else is dyed with `tint`.
 */
export const WATER = {
  deep: [0.03, 0.36, 0.72],
  flat: [0.5, 0.78, 0.96],
  line: [0.86, 0.96, 1],
  fog: [0.06, 0.33, 0.6],
  tint: [0.4, 0.7, 0.92],
} as const;

/** Exponential squared fog: how fast the mist closes per unit of distance. */
export const FOG_DENSITY = 0.00022;
export const UNDERWATER_FOG_DENSITY = 0.0022;

/** Points at the sun. Off every axis, so all four walls of a room get their own grey. */
export const SUN_DIRECTION = [0.42, 0.8, 0.3] as const;

/** One baked shadow map per room. */
export const SHADOW_UNITS_PER_TEXEL = 1.5;
export const SHADOW_MAX_SIZE = 4096;
export const SHADOW_MIN_SIZE = 256;
/** That of the platforms is drawn in every frame, so it is smaller. `room` is what it has free around them, in units. */
export const MOVER_SHADOW = { most: 2048, room: 16 } as const;

/**
 * Arrows run over a booster the way it pushes. A face that the push goes through, or all but, has rings
 * instead: `leastRun` is how much of the push has to go along a face for arrows. The others are for the shader.
 */
export const BOOSTER_LOOK = { leastRun: 0.35, period: '64.0', lane: '96.0', speed: '160.0', pane: '0.16', arrow: '0.62', edge: '0.9' } as const;

/** Lowest first. The sky comes after the solid things: by then most of it is covered and costs nothing. */
export const DRAW_ORDER = { solid: 0, sky: 0.5, label: 1, water: 2, glass: 3, gate: 4 } as const;
/** Heights of a mist that nothing is ever in. */
export const NO_MIST = { top: -1e6, bottom: -2e6 } as const;

export const CAMERA_NEAR = 4;
export const CAMERA_FAR = 14000;
/** The same for an open view, which may be far outside of the map. */
export const CAMERA_FAR_CLEAR = 60_000;
/** A flat view sees everything in front of it and behind it, in units each way. */
export const FLAT_DEPTH = 200_000;
/** Source measures field of view across a 4:3 picture and widens it on wider screens. */
export const FOV_ASPECT = 4 / 3;

export const MAX_PIXEL_RATIO = 2;
/** About 2560 x 1440. Bigger windows render below native size instead of slower. */
export const MAX_PIXELS = 3_700_000;

/** What the static shader draws on a face. Order matches the branches in static.glsl.ts. */
export const FACE_KIND = {
  wall: 0,
  floor: 1,
  block: 2,
  start: 3,
  goal: 4,
  surf: 5,
  ladder: 6,
  glass: 7,
} as const;

/**
 * How much of what is behind it a pane covers: between its lines, on them, and
 * along its edges. From `near` to `far`, in units, that goes down to `rest` of it.
 * Written as text, since a shader wants a point in every number.
 */
export const GLASS = { pane: '0.3', line: '0.42', edge: '0.9', grey: '0.38', near: '900.0', far: '3600.0', rest: '0.2' } as const;

/** Edges flatter than this many degrees (round columns) get no line. */
export const SMOOTH_EDGE_DEGREES = 50;
/** Probe points along each edge that decide what it meets. */
export const EDGE_PROBES = [0.04, 0.27, 0.5, 0.73, 0.96] as const;
export const EDGE_PROBE_OFFSET = 1;
export const EDGE_PROBE_DEPTH = 0.5;
/** Line strength where two faces of one room meet in a corner, against 1 on an outer edge. */
export const INNER_EDGE_LINE = 0.35;
export const NO_EDGE = 1e4;

/** Pixels along one side of the picture in a portal, and how far it stands off the wall behind it. */
export const PORTAL_PICTURE = 256;
export const PORTAL_LIFT = 0.5;

export const LABEL_ATLAS_WIDTH = 2048;
export const LABEL_ATLAS_MAX_HEIGHT = 4096;
/** Textures for the text of one room. When it does not fit in these, all letters shrink. */
export const LABEL_ATLAS_MAX_PAGES = 4;
/** By how much they shrink at a time, down to this many pixels. */
export const LABEL_SHRINK = 0.8;
export const LABEL_LEAST_PIXELS = 4;
export const LABEL_PADDING = 6;
export const LABEL_LINE_HEIGHT = 1.05;
export const LABEL_MIN_PIXELS = 32;
export const LABEL_MAX_PIXELS = 112;
export const LABEL_PIXELS_PER_UNIT = 1.6;
export const LABEL_FONT = '600 {size}px "Barlow Condensed", sans-serif';
export const LABEL_ANISOTROPY = 8;
