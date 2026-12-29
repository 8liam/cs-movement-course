import { expect, it } from 'vitest';
import type { BoardEntry } from '../../board/board-file';
import { placingOf } from './placing';

const entry = (ticks: number, id: number): BoardEntry => ({ user: { id, login: `person-${id}` }, ticks, falls: 0, teleports: 0, issue: id, day: '2026-12-29' });
const RUNS = [entry(100, 1), entry(110, 2), entry(110, 3), entry(120, 4)];

it.each([
  ['faster than all', 99, 1],
  ['as fast as the first, who was there before', 100, 2],
  ['as fast as two others', 110, 4],
  ['slower than all', 500, 5],
])('places a run that is %s', (_, ticks, place) => {
  expect(placingOf({ count: RUNS.length, runs: RUNS }, ticks, null)).toEqual({ place, leader: RUNS[0], own: null });
});

it('knows no place behind the runs that a board shows, and no leader of an empty one', () => {
  expect(placingOf({ count: 9, runs: RUNS }, 500, null).place).toBeNull();
  expect(placingOf({ count: 9, runs: RUNS }, 119, null).place).toBe(4);
  expect(placingOf({ count: 0, runs: [] }, 500, null)).toEqual({ place: 1, leader: null, own: null });
});

it('does not count the run that this person has there already', () => {
  expect(placingOf({ count: 4, runs: RUNS }, 105, 1)).toEqual({ place: 1, leader: RUNS[0], own: RUNS[0] });
  expect(placingOf({ count: 4, runs: RUNS }, 115, 2)).toEqual({ place: 3, leader: RUNS[0], own: RUNS[1] });
});
