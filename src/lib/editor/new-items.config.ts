import type { Point } from '../geometry/geometry.types';
import type { MapFile, PartOf } from '../map-file/map-file.types';

type Mode = MapFile['mode'];

/** Everything that can be put into a map. */
export const NEW_KINDS = [
  'block', 'wedge', 'stairs', 'window', 'column', 'hull', 'ladder', 'water',
  'ramp-left', 'ramp-right', 'bend-left', 'bend-right', 'platform', 'booster',
  'start', 'stage', 'finish', 'reset', 'floor-sign', 'wall-sign',
] as const;
export type NewKind = (typeof NEW_KINDS)[number];

/** What a map of each mode needs most comes first. */
export const PALETTE_ORDER = {
  bhop: ['block', 'platform', 'booster', 'wedge', 'column', 'window', 'stairs', 'hull', 'ladder', 'water', 'ramp-left', 'ramp-right', 'bend-left', 'bend-right'],
  surf: ['ramp-left', 'ramp-right', 'bend-left', 'bend-right', 'block', 'booster', 'platform', 'window', 'hull', 'water', 'wedge', 'column', 'stairs', 'ladder'],
  kz: ['block', 'ladder', 'wedge', 'column', 'platform', 'booster', 'stairs', 'window', 'hull', 'water', 'ramp-left', 'ramp-right', 'bend-left', 'bend-right'],
} as const satisfies Record<Mode, readonly NewKind[]>;
export const PALETTE_ZONES = ['start', 'stage', 'finish', 'reset'] as const satisfies readonly NewKind[];
export const PALETTE_SIGNS = ['floor-sign', 'wall-sign'] as const satisfies readonly NewKind[];

/** Across the way the camera looks, up, and along it. */
type Size = Point;
type RampNumbers = Pick<PartOf<'ramp'>, 'length' | 'fall' | 'width' | 'steepness'>;

interface Sizes {
  readonly block: Size;
  readonly wedge: Size;
  readonly stairs: Size;
  readonly window: Size;
  readonly column: { readonly radius: number; readonly height: number };
  readonly hull: Size;
  readonly ladder: Size;
  readonly water: Size;
  readonly ramp: RampNumbers;
  /** `travel` goes the way the camera looks. */
  readonly platform: { readonly size: Size; readonly travel: number };
  readonly booster: { readonly size: Size; readonly speed: number; readonly pitch: number };
  readonly reset: Size;
}

/** Sizes to start with: a hop, a jump of KZ and a surf ramp that work as they are. */
export const NEW_SIZES = {
  bhop: {
    block: [128, 16, 128],
    wedge: [128, 64, 128],
    stairs: [128, 64, 128],
    window: [256, 192, 16],
    column: { radius: 64, height: 64 },
    hull: [128, 32, 128],
    ladder: [32, 160, 8],
    water: [256, 96, 256],
    ramp: { length: 512, fall: 0.3, width: 192, steepness: 1.25 },
    platform: { size: [128, 16, 128], travel: 256 },
    booster: { size: [128, 32, 128], speed: 700, pitch: 30 },
    reset: [512, 16, 512],
  },
  surf: {
    block: [512, 16, 512],
    wedge: [256, 128, 256],
    stairs: [256, 128, 256],
    window: [512, 384, 16],
    column: { radius: 64, height: 256 },
    hull: [256, 64, 256],
    ladder: [32, 256, 8],
    water: [512, 128, 512],
    ramp: { length: 1200, fall: 0.35, width: 320, steepness: 1.25 },
    platform: { size: [256, 16, 256], travel: 512 },
    booster: { size: [256, 192, 64], speed: 1500, pitch: 0 },
    reset: [1024, 16, 1024],
  },
  kz: {
    block: [96, 48, 96],
    wedge: [96, 48, 128],
    stairs: [96, 96, 128],
    window: [256, 192, 16],
    column: { radius: 32, height: 96 },
    hull: [96, 48, 96],
    ladder: [32, 256, 8],
    water: [256, 128, 256],
    ramp: { length: 512, fall: 0.3, width: 192, steepness: 1.25 },
    platform: { size: [96, 16, 96], travel: 192 },
    booster: { size: [64, 16, 64], speed: 450, pitch: 60 },
    reset: [512, 16, 512],
  },
} as const satisfies Record<Mode, Sizes>;

/** Start, stage and finish. Placed on a block they cover the top of it. */
export const ZONE_SIZE = [256, 96, 256] as const satisfies Size;
/** Only blocks with sides between these are covered as a whole. */
export const ZONE_FIT = { least: 32, most: 2048 } as const;

/** Degrees a new bend turns, and its steps. */
export const BEND_TURN = 45;
export const COLUMN_SIDES = 12;
export const STAIR_STEPS = 8;
/** Of the wall: how much of it is left beside, under and over a new hole. */
export const HOLE_RIM = { side: 0.25, low: 0.25, high: 0.25 } as const;
/** Of the size: how far the top of a new free shape is drawn in, so that it does not look like a block. */
export const HULL_TAPER = 0.25;
/** Seconds of a new platform. */
export const PLATFORM_TIME = { seconds: 2, wait: 0.5 } as const;
export const NEW_TEXT = 'Text';
/** Units and tries for a new part that would stand on the spawn. */
export const AHEAD = { step: 32, most: 64 } as const;
