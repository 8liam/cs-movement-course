import { LEAST_PIECE } from '../room/ramp.config';

/** The version of the format this package reads and writes. */
export const MAP_VERSION = 1;

/** Of the text that is hashed. Goes up when that text is put together in another way. */
export const HASH_VERSION = 1;

/** Lower case letters, digits and hyphens. */
export const ID_PATTERN = /^[a-z0-9-]+$/;
/** Windows keeps these names for devices, with any extension. A project may be opened there later. */
export const DEVICE_NAMES = /^(?:con|prn|aux|nul|com\d|lpt\d)$/;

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
  leastSize: LEAST_PIECE,
  signSize: 1024,
  airAccelerate: 10_000,
  prespeed: 3500,
  corners: { min: 4, max: 32 },
  sides: { min: 3, max: 32 },
  steps: { min: 2, max: 64 },
  /** All of them are looked at in every tick, wherever the player is. */
  platforms: 100,
  boosters: 200,
  /** The physics cuts every speed to this. */
  boosterSpeed: { min: 1, max: 3500 },
  /** Straight up and straight down. */
  boosterPitch: 90,
  /** From one end of the way of a platform to the other. */
  travelSeconds: { min: 0.1, max: 600 },
  platformWait: 600,
  /** Up to a whole round with the longest way and the longest wait. */
  platformOffset: 2400,
  platformSpeed: 3500,
} as const;

export const PRESETS = ['bhop', 'surf', 'kz', 'kzt', 'skz', 'vnl', 'stock', 'ksf'] as const;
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
  'version', 'title', 'mode', 'author', 'movement', 'tickRate', 'prespeed', 'checkpoints', 'killY',
  'airAccelerate', 'autobhop', 'bhopSpeedClamp', 'prestrafe', 'stamina', 'game',
  'id', 'type', 'name', 'text', 'at', 'yaw', 'pitch', 'on', 'size', 'align', 'tone',
  'min', 'max', 'rise', 'low', 'steps', 'hole', 'points', 'radius', 'height', 'sides',
  'face', 'length', 'fall', 'fallAtEnd', 'turn', 'width', 'steepness', 'back', 'speed', 'travel', 'seconds', 'wait', 'offset', 'surface',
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
  /** Spots tried in a zone on each axis, before looking closer. */
  zoneGrid: 5,
  /** A zone with more spots than this is not looked at closer. */
  zoneSpots: 20_000,
  /** Positions tried in one map, for all zones and spawns together. */
  positions: 100_000,
  /** So far off a wall a player is not touching it. */
  gap: 0.1,
  /** A platform that goes a shorter way than this stands still. */
  travel: 1,
  /** Units a second. Hardly anybody gets on a platform that is faster. */
  platformSpeed: 1000,
} as const;
