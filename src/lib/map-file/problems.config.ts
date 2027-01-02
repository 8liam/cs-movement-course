import { LIMITS, MAP_VERSION } from './map-file.config';

/** What went wrong, in words for someone who builds maps and does not program. The name of the part goes in front. */
export const CHECK_TEXT = {
  box: (axis: string, min: number, max: number) =>
    max <= min
      ? `max ${axis} has to be more than min ${axis}. They are ${max} and ${min}.`
      : `it is too thin along ${axis}. There have to be at least ${LIMITS.leastSize} units between min ${axis} and max ${axis}.`,
  wedge: (low: number, height: number) =>
    `low has to be less than the full height, which is ${height}. It is ${low}. For a flat top, make it a block.`,
  wedgeLow: (low: number) => `low has to be 0 or at least ${LIMITS.leastSize}. It is ${low}.`,
  steps: (steps: number, most: number) =>
    most < LIMITS.steps.min
      ? `it is too small for stairs. Every step has to be at least ${LIMITS.leastSize} high and deep. Make it larger, or make it a block.`
      : `it has too many steps for its size. Every step has to be at least ${LIMITS.leastSize} high and deep, so it can have ${most}. It has ${steps}.`,
  platformSpeed: (speed: number, least: number) =>
    `it is too fast. It goes ${speed} units a second, and ${LIMITS.platformSpeed} is the most. Make seconds at least ${least}, or travel shorter.`,
  rampTight: (length: number, reach: number) =>
    `the bend is too tight for a length of ${length}. On the inside of the bend the solid reaches ${reach} from the ridge, which is past the middle of the bend.`,
  rampPieces: (pieces: number) => `it is too short for the ${pieces} pieces it is cut into. Each has to be at least ${LIMITS.leastSize} long.`,
  rampLonger: (least: number) => `length at least ${least}`,
  rampStraighter: (turn: number, most: number) => (turn < 0 ? `turn at least ${-most}` : `turn at most ${most}`),
  rampWays: (ways: readonly string[]) => (ways.length === 0 ? 'Make it less wide.' : `Make ${ways.join(', or ')}.`),
  holeAxes: ['across', 'up'],
  holeSize: (axis: string, min: number, max: number) =>
    `the hole has no size ${axis}. Its max has to be more than its min. They are ${max} and ${min}.`,
  holeOutside: (axis: string, min: number, max: number, size: number) =>
    `the hole goes past the edge of the wall. The wall goes from 0 to ${size} ${axis}, and the hole from ${min} to ${max}.`,
  holeStrip: (end: 'min' | 'max', axis: string, strip: number, edge: number) =>
    `the hole leaves a strip of wall that is only ${strip} thick at its ${end} ${axis}. Make the strip at least ${LIMITS.leastSize}, or set hole ${end} ${axis} to ${edge} for a hole that reaches the edge.`,
  holeOnly: 'the hole is as large as the wall, so nothing is left of it. Make the hole smaller or delete the window.',
} as const;

export const HULL_TEXT = {
  same: (corner: number, other: number) => `corner ${corner} is in the same place as corner ${other}. Move one or delete it.`,
  inside: (corner: number) => `corner ${corner} is not at the outside of the shape, so it would vanish. Move it out or delete it.`,
  flat: 'all corners lie in one plane, so there is nothing solid. Move one of them out of it.',
  thin: 'the shape is too thin, or some corners are too close to each other. Move them apart.',
} as const;

export const PROBLEM_TEXT = {
  fileSize: (bytes: number) => `The file is too large. It has ${bytes} bytes, and a map can have ${LIMITS.file}.`,
  syntax: (line: number, column: number) =>
    `The file is not valid JSON. Something is wrong at line ${line}, character ${column}. Often it is a comma or a quote that is missing or one too many.`,
  cutOff: 'The file is not valid JSON. It ends in the middle, so a part of it is missing.',
  notMap: 'The file is not a map. A map is one JSON object, with { at the start and } at the end.',
  newer: (version: number) =>
    `This map was made with a newer version of cs-movement-course. It has format ${version}, and this version reads up to ${MAP_VERSION}. Update cs-movement-course to open it.`,
  tooMany: (list: string, count: number, most: number) => `Map: there are too many ${list}. It has ${count}, and a map can have ${most}.`,
  tooDeep: 'The file has lists or groups inside each other too many times, so it can not be read.',
  sameKey: (key: string, line: number) => `The key ${key} is written again on line ${line}, in the same { }. Delete one of the two.`,
  notFinite: 'it can not be laid out, because its numbers are too large or too small together. Change them.',
  notSolid: 'it is too thin or too small to be something solid. Make it larger.',
  sameId: (id: string, other: string) => `the id ${id} is taken by ${other}. Give one of them another.`,
  solids: (count: number) =>
    `Map: it is made of too many pieces. It has ${count} when all bends, stairs and windows are cut up, and a map can have ${LIMITS.solids}.`,
  movers: (list: 'platforms' | 'boosters', count: number) => `Map: there are too many ${list}. It has ${count}, and a map can have ${LIMITS[list]}.`,
  tooFar: `it reaches too far out. Everything has to stay within ${LIMITS.coordinate} units of the middle of the map.`,
  missing: (what: string) => `is missing. It has to be ${what}.`,
  wrong: (what: string, value: string) => `has to be ${what}. It is ${value}.`,
  unknownKey: (key: string, known: readonly string[]) => `${key} does not belong here. Check the spelling. Possible are ${known.join(', ')}.`,
  unknown: 'is not right.',
} as const;

export const EXPECTED_TEXT = {
  number: 'a number',
  int: 'a whole number',
  string: 'text in quotes',
  boolean: 'true or false',
  array: 'a list in [ ]',
  tuple: 'a list in [ ]',
  object: 'a group in { }',
  id: 'made of lower case letters, digits and hyphens',
  positive: 'more than 0',
  atLeast: (value: number) => `at least ${value}`,
  atMost: (value: number) => `at most ${value}`,
  letters: (most: number) => `at most ${most} characters long`,
  notEmpty: 'at least one character long',
  entries: (count: number) => `a list of ${count} numbers`,
  leastEntries: (count: number) => `a list of at least ${count}`,
  mostEntries: (count: number) => `a list of at most ${count}`,
  movement: 'the name of a preset (bhop, surf, kz, kzt, skz, vnl, stock or ksf) or a group of settings in { }',
} as const;

/** Texts and keys longer than this are cut in a message. */
export const SHOWN_LENGTH = 40;
export const SHOWN_VALUES = { list: (count: number) => `a list of ${count}`, object: 'an object' } as const;
export const AXIS_NAMES = ['x', 'y', 'z'] as const;
export const ACROSS_NAMES = ['across', 'up'] as const;
export const SUBJECTS = { map: 'Map', part: 'Part', zone: 'Zone', sign: 'Sign' } as const;

export const WARNING_TEXT = {
  bend: (face: string) =>
    `it bends toward the side that is ridden, which throws riders off. A ramp that is ridden on the ${face} is easier when turn is ${face === 'left' ? 'below' : 'above'} 0.`,
  steepness: 'one of its faces is about as steep as the steepest ground a player can stand on (1.02). Make it flatter to walk on it, or 1.2 and more to surf on it.',
  spawnBlocked: 'there is no room to stand at the spawn. Move it out of the solid around it.',
  spawnInAir: 'the spawn is in the air or on a slope. Put it on level ground.',
  spawnTooLow: 'the spawn is under the height at which a player has fallen, so nobody can start there. Move it up, or make that height lower.',
  noStart: 'Map: there is no start zone, so the clock never runs.',
  noFinish: 'Map: there is no finish zone, so nobody can complete the map.',
  zoneBlocked: 'nobody can get into this zone. It is inside something solid, or under the height at which a player has fallen by then.',
  unchecked: (count: number) =>
    `Map: there is too much in it to look everywhere, so ${count} of its zones and spawns ${count === 1 ? 'was' : 'were'} not checked. Try yourself whether a player has room there.`,
  platformStill: 'it goes nowhere. Drag the dot at the end of its way, or change travel.',
  platformFast: (speed: number) => `it goes ${speed} units a second, which is hard to get on. Make seconds longer.`,
  platformBegins: 'its way begins inside something solid.',
  platformEnds: 'its way ends inside something solid.',
  platformTooLow: 'its way goes under the height at which a player has fallen, so whoever stands on it falls. Move it up, or make that height lower.',
  platformInWay: 'a platform comes through the spawn. Move one of the two.',
  boosterBlocked: 'nobody can get into this booster. Move it out of the solid around it.',
  boosterWeak: (least: number) => `it is too weak to lift anybody off the ground. Make its speed more than ${least}.`,
  boosterHeld: 'with this movement nobody runs faster than 250 on the ground, so it only helps who jumps. Give it a pitch, so that it lifts players.',
  samePlace: (other: string) => `it is in exactly the same place as ${other}. One of them can go.`,
} as const;
