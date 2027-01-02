import type { Box, Convex, Point } from '../geometry/geometry.types';
import type { Game } from '@unsurf/cs-movement';
import type { MODES, TICK_RATES } from './room.config';

/** The name of a map. Free to choose, but no two maps in a course share one. */
export type RoomId = string;

/** Paint only. Slopes, surf faces, ladders and water get their look from what they are. Glass is as solid as the rest. It lets a player see what is behind a wall with a hole in it. */
export type Surface = 'wall' | 'floor' | 'block' | 'start' | 'goal' | 'glass';

/** Where the lines on a slope are measured from: one straight part of its ridge. */
export interface Ruling {
  readonly from: Point;
  readonly to: Point;
  /** Length of the ridge before this part, so the lines go on from the last one. */
  readonly laid: number;
}

/** A solid, a ladder or a body of water, ready to be played and drawn. */
export interface BuiltVolume extends Convex {
  /** The part of a map file it belongs to. */
  readonly partId?: string;
}

export interface BuiltSolid extends BuiltVolume {
  readonly ruling?: Ruling;
  readonly surface: Surface;
}

/** A solid that goes to another place and back, for as long as the map is played. It is laid out where its way begins. */
export interface BuiltPlatform extends BuiltVolume {
  readonly surface: Surface;
  /** From one end of its way to the other. */
  readonly travel: Point;
  /** From one end to the other. */
  readonly seconds: number;
  /** At each end. */
  readonly wait: number;
  /** How far ahead of its beginning it is when a player spawns, in seconds. */
  readonly offset: number;
}

/** A volume that gives whoever is in it at least this speed in its direction. Nothing solid. */
export interface BuiltBooster extends BuiltVolume {
  /** One unit long. */
  readonly push: Point;
  readonly speed: number;
}

/** All that takes up space. */
export interface LaidParts {
  readonly solids: readonly BuiltSolid[];
  readonly ladders: readonly BuiltVolume[];
  readonly water: readonly BuiltVolume[];
  readonly platforms: readonly BuiltPlatform[];
  readonly boosters: readonly BuiltBooster[];
}

/**
 * start: the run is armed inside it and the clock starts on leaving.
 * finish: stops the clock.
 * reset: sends the player back to the start of the room.
 */
export type ZoneKind = 'start' | 'finish' | 'reset';

export interface Zone extends Box {
  readonly kind: ZoneKind;
}

/**
 * A part of a long course with a start of its own. Going through the zone, on
 * foot or in the air, reaches it. After that a fall goes back to its spawn and
 * the clock keeps running.
 */
export interface Stage {
  readonly zone: Box;
  readonly spawn: Spawn;
  /** Feet below this height have fallen, while this is the stage being played. */
  readonly lowest: number;
  /** The zone is a gate to the spawn, and not above it. */
  readonly isWarp?: boolean;
}

/** A way to another room, in a doorway. */
export interface Portal {
  readonly to: RoomId;
  /** Middle of its lower edge. */
  readonly at: Point;
  /** The way a player looks who walks into it. */
  readonly yaw: number;
}

export type LabelAlign = 'left' | 'center' | 'right';
/** ink: dark text for pale surfaces. paper: pale text for dark ones. */
export type LabelTone = 'ink' | 'paper';

export interface Label {
  /** Lines are split on \n. */
  readonly text: string;
  /** Centre of the text block's edge or middle, by `align`. Vertically centred. */
  readonly at: Point;
  /** Text lies on a floor, or stands on a wall. */
  readonly on: 'floor' | 'wall';
  /** The yaw a player looks along to read it upright. */
  readonly yaw: number;
  /** Capital letter height plus line gap, in units. */
  readonly size: number;
  readonly align: LabelAlign;
  readonly tone: LabelTone;
}

/** Everything in a room, in room coordinates. Physics and rendering both read this and nothing else. */
export interface RoomGeometry extends LaidParts {
  readonly zones: readonly Zone[];
  /** In the order they are played, without the first: that one starts at the spawn. */
  readonly stages: readonly Stage[];
  readonly portals: readonly Portal[];
  readonly labels: readonly Label[];
}

/**
 * What a turn does to the speed on the ground. off: never more than the
 * running speed, as on stock servers. free: whatever the physics gives, about
 * 256 u/s. kzt: up to 276 u/s as in KZTimer, where hops keep up to 380.
 * skz: up to 276 u/s as in SimpleKZ, where a hop keeps a fifth of its speed and 200.
 */
export type Prestrafe = 'off' | 'free' | 'kzt' | 'skz';

/** The movement settings a room picks for itself. */
export interface MovementSettings {
  readonly airAccelerate: number;
  readonly autobhop: boolean;
  /** Caps takeoff speed at 286 u/s. */
  readonly bhopSpeedClamp: boolean;
  readonly prestrafe: Prestrafe;
  readonly stamina: boolean;
  /**
   * Whose player it is. css is Counter-Strike: Source: 62 units tall and 45 ducked, with its duck, and the friction
   * and acceleration of its servers. Without it csgo.
   */
  readonly game?: Game;
}

/** time: start to finish, lower is better. distance: longest level jump, higher is better. */
export type ScoreKind = 'none' | 'time' | 'distance';

export interface Spawn {
  /** Feet position. */
  readonly at: Point;
  readonly yaw: number;
  readonly pitch?: number;
}

export type Mode = (typeof MODES)[number];
export type TickRate = (typeof TICK_RATES)[number];

export interface RoomDefinition {
  readonly id: RoomId;
  readonly title: string;
  /** What to do here, in one line. */
  readonly goal?: string;
  /** How to do it, one or two lines split on \n. Also shown inside the room. */
  readonly hint?: string;
  readonly settings: MovementSettings;
  /** As players call it. Without it 128. Everybody plays a map at the same rate, because ticks go differently at another one. */
  readonly tickRate?: TickRate;
  readonly score: ScoreKind;
  /** Decides the wall of the hub its portal is on. */
  readonly mode?: Mode;
  /** Horizontal speed limit in the start zone, as surf timers have. Later stages keep all speed. */
  readonly prespeed?: number;
  /** Two keys set a checkpoint and go back to it. */
  readonly checkpoints?: boolean;
  /**
   * Must hold the whole room. Every room has a world of its own, so its coordinates mean the same alone
   * and beside other rooms. By habit a room starts at [0, 0, 0] and runs away from there along -Z.
   */
  readonly bounds: Box;
  /** Feet below this height send the player back to the start of the room. */
  readonly killY: number;
  /** The same for a run that is still in the first of several stages. */
  readonly lowest?: number;
  /**
   * Geometry fades out between these heights, so pits need no floor. `fall` is
   * how far the mist sinks per unit into the room, for a course that goes downhill.
   */
  readonly mist: { readonly top: number; readonly bottom: number; readonly fall?: number };
  readonly spawn: Spawn;
  readonly build: (builder: RoomBuilder) => void;
}

export interface LabelOptions {
  readonly at: Point;
  readonly yaw?: number;
  readonly size?: number;
  readonly align?: LabelAlign;
  readonly tone?: LabelTone;
}

export interface RoomBuilder {
  /** Axis-aligned solid from two opposite corners. */
  box(min: Point, max: Point, surface?: Surface): void;
  /** Convex solid spanned by its corners: ramps, wedges, roofs, columns. */
  hull(points: readonly Point[], surface?: Surface): void;
  /** One part of a slope made of several. */
  slope(points: readonly Point[], ruling: Ruling): void;
  /** Solid ladder brush. Every side face can be climbed, the top cannot. */
  ladder(min: Point, max: Point): void;
  /** Swimmable volume, not solid. Its top is the surface. */
  water(min: Point, max: Point): void;
  /** Things that are laid out already, after what is there. */
  add(parts: LaidParts): void;
  zone(kind: ZoneKind, min: Point, max: Point): void;
  stage(stage: Stage): void;
  portal(portal: Portal): void;
  floorText(text: string, options: LabelOptions): void;
  wallText(text: string, options: LabelOptions): void;
}
