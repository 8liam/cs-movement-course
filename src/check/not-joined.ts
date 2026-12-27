import type { Stuck } from './check.types';

/** Each stage was done by itself, and only the run that does them all in one go is missing. Then no stage has a place where it got stuck. */
export function isNotJoined(stuck: readonly Stuck[], stages: number): boolean {
  return stages > 1 && stuck.length === stages && stuck.every(({ from, to }) => from === null && to === null);
}
