import type { ProMove } from '../hand/pro-bot.types';
import type { Moves } from '../moves/moves';
import type { Random } from '../moves/random';
import type { Surface, Surfaces } from '../surfaces/surfaces.types';
import type { Moment, Simulator } from './simulator';
import type { Place } from './where';

/** What a search needs to know about a stage. */
export interface Ground {
  readonly simulator: Simulator;
  readonly surfaces: Surfaces;
  readonly moves: Moves;
  readonly random: Random;
  readonly stage: number;
}

/** The end of a move, with the way that led there. */
export interface Stop {
  readonly moment: Moment;
  readonly place: Place;
  /** Null for the first one. A null move stands still. */
  readonly by: { readonly move: ProMove | null; readonly from: Stop } | null;
  /** Moves so far, or with errors measured, how unlikely they all are to work: the sum of -log of each one's share. Less is better. */
  readonly cost: number;
}

export interface Lesson {
  readonly from: Stop;
  readonly move: ProMove;
  readonly missedBy: number;
}

export interface Edge {
  /** Null for leaving a ladder or a slope: where that leads is not up to the move. */
  readonly to: Surface | null;
  hope: number;
  tries: number;
  hits: number;
  /** The closest miss so far. */
  closest: number;
  works: Lesson[];
  misses: Lesson[];
  /** Keys of the places where it ended. */
  readonly ends: Set<string>;
  /** The least cost of a move that worked. */
  cost: number;
  /** From 0 to 1: how likely the easiest way through the stage goes along here. */
  use: number;
}

export interface Node {
  readonly place: Place;
  readonly bins: Map<string, Stop>;
  readonly stops: Stop[];
  readonly edges: Map<number, Edge>;
  /** Stops so far, and how many there were when the ways out were last looked at. */
  found: number;
  seen: number;
}

export type Nodes = ReadonlyMap<string, Node>;

/** Moves that worked, by the place they start from and the surface they lead to. */
export type Lessons = ReadonlyMap<string, readonly ProMove[]>;

/** How unlikely a move is to work for a person, as -log of the share. */
export type CostOf = (from: Stop, move: ProMove, to: Stop) => number;
