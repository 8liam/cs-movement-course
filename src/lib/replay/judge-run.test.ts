import { describe, expect, it } from 'vitest';
import { SENSITIVITY_RANGE } from '../input/view-angles.config';
import { buildRoom } from '../map/map';
import type { BuiltRoom } from '../map/map.types';
import { FREE_MOVEMENT } from '../room/room.config';
import { DASH_ROOM, PLAIN_ROOM } from '../testing/fixtures';
import { seededRandom } from '../testing/fuzz';
import { CourseHands, REPLAY_ROOM } from '../testing/replay-course';
import { judgeRun } from './judge-run';
import { LiveRun } from './live-run';
import { playReplay } from './play-replay';
import type { JudgeProblem } from './replay.config';
import { decodeReplay, encodeReplay } from './replay-codec';
import type { Replay } from './replay.types';

const HASH = 'a'.repeat(64);
const MOST_TICKS = 8000;

/** Plays until there is a replay. `act` moves the hands before each tick. */
function record(room: BuiltRoom, sensitivity: number, handsOf: (live: LiveRun) => () => void): { replay: Replay; ticks: number } {
  const replays: Replay[] = [];
  const live = new LiveRun({
    map: { rooms: [room] },
    hands: { sensitivity, tickRate: 128 },
    hashOf: () => HASH,
    events: { onReplay: (replay) => replays.push(replay) },
  });
  const act = handsOf(live);
  for (let tick = 0; tick < MOST_TICKS && replays.length === 0; tick++) {
    act();
    live.tick();
  }
  const [replay] = replays;
  if (replay === undefined) throw new Error('Never finished.');
  return { replay, ticks: live.sandbox.run.ticks };
}

function dash(room: BuiltRoom, sensitivity = 1): Replay {
  return record(room, sensitivity, (live) => () => {
    live.sandbox.player.input.forward = true;
    // Does nothing in a map without checkpoints, and must not end up in the replay.
    live.setCheckpoint();
  }).replay;
}

/** The same with other keys. */
function withKeys(replay: Replay, change: (keys: number[]) => number[]): Replay {
  const keys = change([...replay.keys]);
  const longer = (turns: Int32Array): Int32Array => Int32Array.from(keys, (_, tick) => turns[tick] ?? 0);
  return {
    header: { ...replay.header, ticks: keys.length },
    keys: Uint16Array.from(keys),
    yaw: longer(replay.yaw),
    pitch: longer(replay.pitch),
  };
}

function withHeader(replay: Replay, header: Partial<Replay['header']>): Replay {
  return { ...replay, header: { ...replay.header, ...header } };
}

describe('judgeRun', () => {
  const room = buildRoom(DASH_ROOM);
  const withCheckpoints = buildRoom({ ...DASH_ROOM, checkpoints: true });
  const good = dash(room);

  it('takes a run with a fall, a gate and a teleport, with the ticks the player saw', async () => {
    const course = buildRoom(REPLAY_ROOM);
    const { replay, ticks } = record(course, 1.37, (live) => {
      const hands = new CourseHands(live, 1.37 * 0.022, seededRandom(5));
      return () => {
        hands.act();
        hands.keys.apply(live.sandbox.player);
      };
    });
    const { stages, checksum } = playReplay(course, replay, { hash: HASH });
    expect(stages).toHaveLength(2);
    expect(judgeRun(course, await decodeReplay(await encodeReplay(replay)), { hash: HASH })).toEqual({
      ok: true, ticks, tickRate: 128, teleports: 1, falls: 1, stages, checksum,
    });
  });

  it.each([SENSITIVITY_RANGE.min, SENSITIVITY_RANGE.max])('takes a run at sensitivity %d, at the end of the setting', (sensitivity) => {
    expect(judgeRun(room, dash(room, sensitivity), { hash: HASH })).toMatchObject({ ok: true });
  });

  it('has no limit on how fast the view turns', () => {
    // Half a turn and back, tick after tick, always with the key that leads to the finish.
    let side = -1;
    const { replay } = record(room, 1, (live) => () => {
      side = -side;
      Object.assign(live.sandbox.player.input, { back: side === 1, forward: side === -1 });
      live.turn(side * 8000, 0);
    });
    expect(judgeRun(room, replay, { hash: HASH })).toMatchObject({ ok: true });
  });

  const refused: readonly (readonly [JudgeProblem, string, BuiltRoom, Replay])[] = [
    ['broken', 'a track that is too short', room, { ...good, keys: good.keys.slice(1) }],
    ['other-map', 'another hash', room, withHeader(good, { hash: 'b'.repeat(64) })],
    ['other-physics', 'another physics', room, withHeader(good, { physics: '0.6.3' })],
    ['other-physics', 'another physics, and so another hash', room, withHeader(good, { physics: '0.6.3', hash: 'b'.repeat(64) })],
    ['own-movement', 'movement settings, even those of the map', room, withHeader(good, { movement: FREE_MOVEMENT })],
    ['sensitivity', 'a unit too small', room, withHeader(good, { unit: 0.0021 })],
    ['sensitivity', 'a unit too large', room, withHeader(good, { unit: 0.177 })],
    ['no-clock', 'a map without zones', buildRoom({ ...PLAIN_ROOM, score: 'time' }), good],
    ['no-clock', 'a map that is not scored by time', buildRoom({ ...DASH_ROOM, score: 'none' }), good],
    ['no-checkpoints', 'a checkpoint in a map without', room, withKeys(good, ([first = 0, ...rest]) => [first | 128, ...rest])],
    ['no-checkpoints', 'a teleport in a map without', room, withKeys(good, ([first = 0, ...rest]) => [first | 256, ...rest])],
    ['two-commands', 'both commands at once', withCheckpoints, withKeys(good, ([first = 0, ...rest]) => [first | 384, ...rest])],
    ['no-finish', 'one tick missing', room, withKeys(good, (keys) => keys.slice(0, -1))],
    ['left-over', 'one tick too many', room, withKeys(good, (keys) => [...keys, 0])],
  ];

  it.each(refused)('refuses as %s: %s', (reason, _, where, replay) => {
    const judgement = judgeRun(where, replay, { hash: HASH });
    expect(judgement).toMatchObject({ ok: false, reason });
    expect(judgement).toHaveProperty('message', expect.stringMatching(/\.$/));
  });
});
