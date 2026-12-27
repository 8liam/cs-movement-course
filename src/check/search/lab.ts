import type { BuiltRoom } from '../../lib/map/map.types';
import { Moves } from '../moves/moves';
import { Random } from '../moves/random';
import { surfacesOf } from '../surfaces/surfaces';
import type { Surfaces } from '../surfaces/surfaces.types';
import type { Ground } from './explore.types';
import { Simulator } from './simulator';

/** Keeps the random numbers of two seeds apart. */
const SEED_STEP = 7919;

/** One room with a player in it, as all work of one thread uses it. */
export class Lab {
  readonly simulator: Simulator;
  readonly surfaces: Surfaces;

  constructor(room: BuiltRoom, tickRate: number) {
    this.simulator = new Simulator(room, tickRate);
    this.surfaces = surfacesOf(room);
  }

  groundOf(stage: number, seed: number): Ground {
    const { simulator, surfaces } = this;
    const random = new Random(seed * SEED_STEP + stage);
    return { simulator, surfaces, moves: new Moves(surfaces, random, simulator.room.definition.settings.prestrafe), random, stage };
  }
}
