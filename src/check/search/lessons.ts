import type { ProMove } from '../hand/pro-bot.types';
import type { Surface } from '../surfaces/surfaces.types';
import { EXPLORE } from './explore.config';
import type { Edge, Lessons, Nodes, Stop } from './explore.types';
import { placeKey } from './where';

/** In the place of a surface, for moves that leave one. */
export const LEAVING = -1;
/** In the place of a place, for the end of a stage. */
export const GOAL = 'goal';

export const lessonKey = (place: string, to: Surface | null): string => `${place}>${to?.id ?? LEAVING}`;

/** The way from a surface, or from the air after it, to another one. Null is for leaving it. */
export const keyOf = (from: Surface, isAir: boolean, to: Surface | null): string => lessonKey(placeKey(from, isAir), to);

/** All that worked on some way from the start to the goal, for a search that takes more care. */
export function lessonsOf(nodes: Nodes): Lessons {
  const leads = new Set([GOAL]);
  const isLeading = ({ ends }: Edge): boolean => [...ends].some((end) => leads.has(end));
  for (let size = 0; size < leads.size; ) {
    size = leads.size;
    for (const [key, { edges }] of nodes) if ([...edges.values()].some(isLeading)) leads.add(key);
  }
  return new Map([...nodes].flatMap(([key, { edges }]) => [...edges.values()].filter(isLeading).map((edge): [string, ProMove[]] => [lessonKey(key, edge.to), edge.works.map(({ move }) => move)])));
}

/** Puts together what several searches learned. */
export function mergeLessons(all: readonly Lessons[]): Lessons {
  const merged = new Map<string, ProMove[]>();
  for (const lessons of all) for (const [key, moves] of lessons) merged.set(key, [...(merged.get(key) ?? []), ...moves]);
  return merged;
}

/** Gives more turns to the moves on the easiest ways through the stage, as far as they are known. */
export function weigh(nodes: Nodes, goals: readonly Stop[]): void {
  const best = Math.min(...goals.map(({ cost }) => cost));
  if (!Number.isFinite(best)) return;
  const go = new Map([[GOAL, 0]]);
  const restOf = ({ ends }: Edge): number => Math.min(...[...ends].map((end) => go.get(end) ?? Infinity));
  for (let changed = true; changed; ) {
    changed = false;
    for (const [key, { edges }] of nodes) {
      const least = Math.min(...[...edges.values()].map((edge) => edge.cost + restOf(edge)));
      if (least >= (go.get(key) ?? Infinity) - EXPLORE.careful.same) continue;
      go.set(key, least);
      changed = true;
    }
  }
  for (const { stops, edges } of nodes.values()) {
    const come = Math.min(...stops.map(({ cost }) => cost));
    for (const edge of edges.values()) edge.use = EXPLORE.careful.least + Math.exp((best - Math.max(best, come + edge.cost + restOf(edge))) / EXPLORE.careful.spread);
  }
}
