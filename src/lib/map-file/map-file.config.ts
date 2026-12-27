/** The version of the format this package reads and writes. */
export const MAP_VERSION = 1;

/** Of the text that is hashed. Goes up when that text is put together in another way. */
export const HASH_VERSION = 1;
/** The exact version of @unsurf/cs-movement. A test compares it with the one that is installed. */
export const PHYSICS_VERSION = '0.7.0';

/** Lower case letters, digits and hyphens. */
export const ID_PATTERN = /^[a-z0-9-]+$/;

/** They keep a map from a stranger from stopping a workflow or a browser. */
export const LIMITS = {
  /** Bytes in a file. */
  file: 2_000_000,
  parts: 4000,
  zones: 500,
  signs: 1000,
  /** In a map that is laid out. */
  solids: 20_000,
  id: 64,
  name: 80,
  title: 80,
  author: 80,
  text: 200,
  /** Coordinates go this far from the origin. */
  coordinate: 65_536,
  /** Degrees either way. */
  yaw: 3600,
  pitch: 89,
  turn: 3600,
  /** Of a ridge, up or down for each unit of length. */
  fall: 10,
  steepness: 100,
  /** A side shorter than this is as good as none. */
  leastSize: 0.01,
  signSize: 1024,
  airAccelerate: 10_000,
  prespeed: 3500,
  corners: { min: 4, max: 32 },
  sides: { min: 3, max: 32 },
  steps: { min: 2, max: 64 },
} as const;

export const PRESETS = ['bhop', 'surf', 'kz', 'kzt', 'stock'] as const;
export const SURFACES = ['block', 'floor', 'wall', 'start', 'goal', 'glass'] as const;
/** The side at which something is highest. */
export const RISES = ['north', 'south', 'west', 'east'] as const;

/** What is used where a file says nothing. */
export const DEFAULTS = { surface: 'block', id: 'map' } as const;

/** From the lowest part of a map down to where a player has fallen. */
export const KILL_ROOM = 256;
/** The edge of a map is this far beyond everything in it. Leaving it is a fall. */
export const EDGE_ROOM = 1024;
/** Where the mist begins and closes, from the height at which a player has fallen. Looks only. */
export const MIST_ROOM = { top: 200, bottom: -100 } as const;

/** In this order a file is written, whatever it is a part of. */
export const KEY_ORDER = [
  'version', 'title', 'mode', 'author', 'movement', 'prespeed', 'checkpoints', 'killY',
  'airAccelerate', 'autobhop', 'bhopSpeedClamp', 'prestrafe', 'stamina',
  'id', 'type', 'name', 'text', 'at', 'yaw', 'pitch', 'on', 'size', 'align', 'tone',
  'min', 'max', 'rise', 'low', 'steps', 'hole', 'points', 'radius', 'height', 'sides',
  'face', 'length', 'fall', 'fallAtEnd', 'turn', 'width', 'steepness', 'back', 'surface',
  'spawn', 'fallsBelow', 'isWarp', 'parts', 'zones', 'signs',
] as const;
/** Written with one entry on a line, so that a change to one part is a change to one line. */
export const LIST_KEYS = ['parts', 'zones', 'signs'] as const;

export const WARNING_LIMITS = {
  /**
   * 1.02 and less can be stood on, so what is close to it is neither ground nor ramp. A little more than 1,
   * because one up for one across is common and safe to stand on.
   */
  steepness: { from: 1.000_001, to: 1.100_001 },
  /** A spawn may be this far over the ground. */
  drop: 8,
  /** Two planes or corners this close are in the same place. Written with this many decimals to compare them. */
  decimals: 3,
  /** Spots tried in a zone on each axis, before looking closer. */
  zoneGrid: 5,
  /** More spots than this are not tried. The zone gets no warning then. */
  zoneSpots: 20_000,
  /** So far off a wall a player is not touching it. */
  gap: 0.1,
} as const;
