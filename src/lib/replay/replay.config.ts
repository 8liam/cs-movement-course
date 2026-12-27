export const REPLAY_VERSION = 1;
export const FILE_FORMAT = 'cs-movement-course/replay';
export const FILE_ENDING = '.replay.json';

/** The physics this package plays with. A test keeps it equal to the one that is installed. */
export const PHYSICS_VERSION = '0.7.0';

/** Bits of the keys in one tick. The last two act once, before the tick. */
export const KEY_BITS = {
  forward: 1,
  back: 2,
  left: 4,
  right: 8,
  jump: 16,
  duck: 32,
  walk: 64,
} as const;
export const CHECKPOINT_BIT = 128;
export const TELEPORT_BIT = 256;
export const ALL_KEYS = 511;

export const REPLAY_LIMITS = {
  /** Characters of a replay as text. */
  text: 256 * 1024,
  /** Characters of a file around that text. */
  file: 256 * 1024 + 1024,
  /** Bytes after unpacking. */
  unpacked: 4 * 1024 * 1024,
  /** 30 minutes at 128 ticks, an hour at 64. */
  ticks: 230_400,
  /** Bytes of the header. */
  header: 4096,
  /** Characters of the id of a map. */
  map: 200,
  /** Characters of a version. */
  version: 64,
  unit: 1,
  airAccelerate: 10_000,
  /** Degrees turned left and right, all added up. The physics has an exact sine up to a bit more than this. */
  turned: 90_000_000,
} as const;

/**
 * Packed bytes handed to the browser at once. Raw deflate grows at most 1,032
 * times, so unpacking never gets more than half a megabyte past the limit.
 */
export const UNPACK_STEP = 512;
/** The most bytes one number may take. */
export const MAX_VARINT_BYTES = 4;
export const CHECKSUM_BYTES = 4;

export const REPLAY_MESSAGES = {
  broken: 'This replay is damaged and can not be read.',
  'too-big': 'This replay is too big to be one of a run here.',
  'too-long': 'This run is too long to keep as a replay.',
  'newer-version': 'This replay was made by a newer version of the game. Update to watch it.',
  'other-map': 'This run was played on another version of this map, so it can not be played here.',
  'other-physics': 'This run was made with another version of the physics. It would go differently here, so it is not played.',
} as const;
export type ReplayProblem = keyof typeof REPLAY_MESSAGES;

/** Why a run gets no place on a board. */
export const JUDGE_MESSAGES = {
  broken: REPLAY_MESSAGES.broken,
  'other-map': 'This run was played on another version of this map.',
  'other-physics': 'This run was made with another version of the physics.',
  'own-movement': 'This run was played with other movement settings than those of the map.',
  sensitivity: 'This run has a sensitivity that the game does not offer.',
  'no-clock': 'This map has no clock. It needs a start and a finish.',
  'no-checkpoints': 'This run uses checkpoints, and this map has none.',
  'two-commands': 'This run sets a checkpoint and teleports in the same tick. The game does one of them in a tick.',
  'no-finish': 'This run does not reach the finish.',
  'left-over': 'This run goes on after the finish.',
} as const;
export type JudgeProblem = keyof typeof JUDGE_MESSAGES;
