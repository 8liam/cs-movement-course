import type { Replay } from '../../lib/replay/replay.types';
import { ReplayPlayer } from '../../lib/replay/replay-player';
import type { Surface, Surfaces } from '../surfaces/surfaces.types';
import { bodyOf } from './body';
import { LAND } from './explore.config';
import type { Lessons } from './explore.types';
import type { Lab } from './lab';
import { keyOf } from './lessons';
import { settleAt, surfaceUnder } from './where';

/** A surface that a run touched, and the stage it was in. */
interface Touch {
  readonly surface: number;
  readonly stage: number;
}

/** The surfaces that a run touches, in order. */
function trailOf({ simulator: { room }, surfaces }: Lab, replay: Replay): readonly Touch[] {
  const player = new ReplayPlayer(room, replay);
  const { sandbox } = player;
  const touched: Touch[] = [];
  while (player.step()) {
    // What it touches on the tick of the finish is behind the end: a search never gets there.
    if (sandbox.run.phase === 'finished') break;
    const surface = surfaceUnder(surfaces, { body: bodyOf(sandbox.player) });
    const { stage } = sandbox.run;
    const last = touched.at(-1);
    if (surface !== null && (surface.id !== last?.surface || stage !== last.stage)) touched.push({ surface: surface.id, stage });
  }
  return touched;
}

/** All parts of the same slope: a ride may begin and end anywhere on it. */
function partsOf({ all }: Surfaces, id: number | undefined): readonly Surface[] {
  const surface = id === undefined ? undefined : all[id];
  if (surface === undefined) return [];
  return surface.kind === 'slope' ? all.filter((other) => other.kind === 'slope' && other.ways[0] === surface.ways[0]) : [surface];
}

/**
 * Where a run went, as the only ways that a search may try. It says nothing
 * about how: the moves are found again.
 */
export function routeAlong(lab: Lab, replay: Replay): Lessons {
  const { simulator, surfaces } = lab;
  const touched = trailOf(lab, replay);
  const goals = surfaces.all.filter(({ kind }) => kind === 'goal');
  const route = new Map<string, never[]>();
  const allow = (from: readonly Surface[], to: readonly Surface[]): void => {
    for (const part of from) {
      // It may hop about on the same floor before it goes on.
      for (const next of [...from, ...to]) for (const isAir of [true, false]) route.set(keyOf(part, isAir, next), []);
      route.set(keyOf(part, false, null), []);
    }
  };
  for (const [index, { surface, stage }] of touched.entries()) {
    const next = touched[index + 1];
    // Only the last surface of a stage leads to its end, or a jump past half of the level would count.
    allow(partsOf(surfaces, surface), [...partsOf(surfaces, next?.surface), ...(next?.stage === stage ? [] : goals)]);
  }
  // A search begins each stage from a standstill where a fall goes back to. A run that came through in one go may never have touched that.
  for (let stage = 0; stage <= simulator.room.stages.length; stage++) {
    const spawn = simulator.atStage(stage, surfaces.slopes, 0);
    const landed = simulator.play(spawn, settleAt(spawn), LAND);
    const pad = landed.kind === 'ended' ? surfaceUnder(surfaces, landed.moment) : null;
    const first = touched.find((touch) => touch.stage === stage && touch.surface !== pad?.id);
    if (pad !== null) allow([pad], first === undefined ? goals : partsOf(surfaces, first.surface));
  }
  return route;
}
