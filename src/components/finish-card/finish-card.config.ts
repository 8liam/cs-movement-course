import { BOARD_LIMITS } from '../../board/board-file.config';
import type { RunKind } from '../../lib/game/run-shelf.config';
import { perSecond } from '../../lib/room/tick-rate';
import { counted, gap, ordinal, seconds } from '../../utils/format';
import type { Finish, FinishWords } from './finish-card.types';

export const KIND_NAMES = { pro: 'Pro', tp: 'TP' } as const satisfies Record<RunKind, string>;

export const FINISH_TEXT = {
  record: 'New record',
  recordOf: (kind: RunKind) => `New ${KIND_NAMES[kind]} record`,
  first: 'First run',
  firstOf: (kind: RunKind) => `First ${KIND_NAMES[kind]} run`,
  best: 'Your best',
  bestOf: (kind: RunKind) => `Your best ${KIND_NAMES[kind]} run`,
  nobody: 'Nobody is on the leaderboard yet.',
  nobodyOf: (kind: RunKind) => `Nobody is on the ${KIND_NAMES[kind]} list yet.`,
  fasterThan: (by: string, login: string) => `${by} faster than ${login}.`,
  slowerThan: (by: string, login: string) => `${by} slower than ${login}.`,
  asFast: (login: string) => `As fast as ${login}.`,
  fasterThanOwn: (by: string) => `${by} faster than your record.`,
  fasterThanBefore: (by: string) => `${by} faster than before.`,
  place: (place: number) => `Would be ${ordinal(place)}.`,
  behind: `Not among the first ${BOARD_LIMITS.shown} yet.`,
  tooLong: 'Too long for the leaderboard.',
  slower: 'Your run on the leaderboard is as fast or faster.',
  send: 'Submit to the leaderboard',
  sendOf: (kind: RunKind) => `Submit to ${KIND_NAMES[kind]}`,
  again: 'Run again',
  watch: 'Watch it',
} as const;

export const FINISH_KEYS = { send: 'Enter', again: 'R', watch: 'V' } as const;

function wordOf({ kind, hasCheckpoints }: Finish, about: 'record' | 'first' | 'best'): string {
  return hasCheckpoints ? FINISH_TEXT[`${about}Of`](kind) : FINISH_TEXT[about];
}

function againstRival(time: number, { login, ticks }: NonNullable<Finish['rival']>, rate: number): string {
  const than = ticks / rate;
  if (time === than) return FINISH_TEXT.asFast(login);
  return time < than ? FINISH_TEXT.fasterThan(gap(time, than, rate), login) : FINISH_TEXT.slowerThan(gap(than, time, rate), login);
}

/** Everything that the card says. */
export function wordsFor(finish: Finish): FinishWords {
  const { kind, hasCheckpoints, ticks, tickRate, teleports, falls, before, rival, placing, sending } = finish;
  const rate = perSecond(tickRate);
  const time = ticks / rate;
  const isRecord = placing?.place === 1 && sending !== 'slower';
  const on = [...(teleports > 0 ? [counted(teleports, 'teleport')] : []), ...(falls > 0 ? [counted(falls, 'fall')] : [])];
  const lines = on.length === 0 ? [] : [`${on.join(', ')}.`];
  if (isRecord && placing.leader === null) lines.push(hasCheckpoints ? FINISH_TEXT.nobodyOf(kind) : FINISH_TEXT.nobody);
  else if (isRecord && placing.leader !== null) {
    const by = gap(time, placing.leader.ticks / rate, rate);
    lines.push(placing.leader === placing.own ? FINISH_TEXT.fasterThanOwn(by) : FINISH_TEXT.fasterThan(by, placing.leader.user.login));
  }
  else {
    if (before !== undefined) lines.push(FINISH_TEXT.fasterThanBefore(gap(time, before, rate)));
    if (placing !== null && sending !== 'slower') lines.push(placing.place === null ? FINISH_TEXT.behind : FINISH_TEXT.place(placing.place));
  }
  // A record is often one over the rival, and then it is said already.
  if (rival !== null && !(isRecord && placing.leader?.user.login === rival.login)) lines.push(againstRival(time, rival, rate));
  if (sending === 'too-long') lines.push(FINISH_TEXT.tooLong);
  if (sending === 'slower') lines.push(FINISH_TEXT.slower);
  return {
    word: wordOf(finish, !isRecord ? 'best' : placing.leader === null ? 'first' : 'record'),
    isRecord,
    time: `${seconds(time)} s`,
    lines,
    send: sending !== 'possible' ? null : hasCheckpoints ? FINISH_TEXT.sendOf(kind) : FINISH_TEXT.send,
  };
}
