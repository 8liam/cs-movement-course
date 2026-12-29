import { describe, expect, it } from 'vitest';
import type { BoardEntry } from '../../board/board-file';
import { wordsFor } from './finish-card.config';
import type { Finish } from './finish-card.types';

const LEADER: BoardEntry = { user: { id: 1, login: 'player-one' }, ticks: 814, falls: 0, teleports: 0, issue: 1, day: '2026-12-29' };
const FINISH: Finish = {
  kind: 'pro', hasCheckpoints: false, ticks: 796, tickRate: 128, teleports: 0, falls: 0, before: undefined, rival: null,
  placing: { place: 1, leader: LEADER, own: null }, sending: 'possible',
};

describe('the card after a best run', () => {
  it('names a record, and who had it', () => {
    expect(wordsFor(FINISH)).toEqual({ word: 'New record', isRecord: true, time: '6.22 s', lines: ['0.14 s faster than player-one.'], send: 'Submit to the leaderboard' });
  });

  it('counts ticks where the screen shows the same time', () => {
    expect(wordsFor({ ...FINISH, ticks: 813 }).lines).toEqual(['1 tick faster than player-one.']);
  });

  it('says how much better it is, and what place that would be', () => {
    const { word, isRecord, lines } = wordsFor({ ...FINISH, before: 6.53, placing: { place: 4, leader: LEADER, own: null } });
    expect([word, isRecord, lines]).toEqual(['Your best', false, ['0.31 s faster than before.', 'Would be 4th.']]);
  });

  it('is the first one on an empty board', () => {
    expect(wordsFor({ ...FINISH, placing: { place: 1, leader: null, own: null } })).toMatchObject({ word: 'First run', isRecord: true, lines: ['Nobody is on the leaderboard yet.'] });
  });

  it('knows the run that the player has on the board', () => {
    const own = { place: 1, leader: LEADER, own: LEADER } as const;
    expect(wordsFor({ ...FINISH, placing: own })).toMatchObject({ word: 'New record', lines: ['0.14 s faster than your record.'] });
    expect(wordsFor({ ...FINISH, ticks: 900, placing: own, sending: 'slower' })).toMatchObject({ word: 'Your best', isRecord: false, lines: ['Your run on the leaderboard is as fast or faster.'], send: null });
  });

  it('compares with the one who is raced, once', () => {
    const slower = { ...FINISH, before: 6.53, placing: { place: 4, leader: LEADER, own: null } };
    expect(wordsFor({ ...slower, rival: { login: 'fast-one', ticks: 700 } }).lines).toEqual(['0.31 s faster than before.', 'Would be 4th.', '0.75 s slower than fast-one.']);
    expect(wordsFor({ ...slower, rival: { login: 'fast-one', ticks: 796 } }).lines.at(-1)).toBe('As fast as fast-one.');
    expect(wordsFor({ ...FINISH, rival: { login: 'player-one', ticks: 814 } }).lines).toEqual(['0.14 s faster than player-one.']);
    expect(wordsFor({ ...FINISH, rival: { login: 'slow-one', ticks: 900 } }).lines).toEqual(['0.14 s faster than player-one.', '0.82 s faster than slow-one.']);
  });

  it('knows Pro and TP', () => {
    const tp = wordsFor({ ...FINISH, kind: 'tp', hasCheckpoints: true, teleports: 3, falls: 1, placing: { place: 2, leader: LEADER, own: null } });
    expect(tp).toMatchObject({ word: 'Your best TP run', lines: ['3 teleports, 1 fall.', 'Would be 2nd.'], send: 'Submit to TP' });
    expect(wordsFor({ ...FINISH, hasCheckpoints: true })).toMatchObject({ word: 'New Pro record', send: 'Submit to Pro' });
  });

  it.each<readonly [string, Partial<Finish>, readonly string[]]>([
    ['without a board', { placing: null, sending: null }, []],
    ['with a run that is too long', { placing: { place: 3, leader: LEADER, own: null }, sending: 'too-long' }, ['Would be 3rd.', 'Too long for the leaderboard.']],
    ['behind the runs that are shown', { placing: { place: null, leader: LEADER, own: null }, sending: 'possible' }, ['Not among the first 100 yet.']],
  ])('%s', (_, change, lines) => {
    const words = wordsFor({ ...FINISH, ...change });
    expect(words).toMatchObject({ word: 'Your best', lines });
    expect(words.send === null).toBe(change.sending !== 'possible');
  });
});
