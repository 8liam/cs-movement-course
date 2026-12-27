import { readFileSync } from 'node:fs';
import type { PlayerController } from '@unsurf/cs-movement';
import { describe, expect, it } from 'vitest';
import { buildMap, buildRoom } from '../map/map';
import type { BuiltRoom } from '../map/map.types';
import { FREE_MOVEMENT, KZT_MOVEMENT, STOCK_MOVEMENT } from '../room/room.config';
import type { MovementSettings, RoomDefinition } from '../room/room.types';
import { TICK_RATES } from '../storage/storage.config';
import { HOP_ROOM, PLAIN_ROOM, SURF_ROOM } from '../testing/fixtures';
import { seededRandom } from '../testing/fuzz';
import { CourseHands, REPLAY_ROOM } from '../testing/replay-course';
import type { Seen } from '../testing/replay-course';
import { LiveRun } from './live-run';
import { playReplay } from './play-replay';
import { ALL_KEYS, PHYSICS_VERSION } from './replay.config';
import { decodeReplay, encodeReplay } from './replay-codec';
import { ReplayPlayer } from './replay-player';
import type { Replay } from './replay.types';
import { RunDriver } from './run-driver';
import { RunRecorder } from './run-recorder';

const HASH = 'a'.repeat(64);
const SENSITIVITY = 1.37;
const UNIT = SENSITIVITY * 0.022;
const MOST_SECONDS = 60;
const MOVEMENTS: readonly (readonly [string, MovementSettings])[] = [
  ['free', FREE_MOVEMENT],
  ['kzt', KZT_MOVEMENT],
  ['stock', STOCK_MOVEMENT],
];

/** Everything about a player that anyone could see, as exact numbers. */
function stateOf(player: PlayerController): number[] {
  const { origin, velocity, yaw, pitch, duckFrac, stamina, onGround, onLadder, surfing, waterLevel } = player;
  return [
    origin.x, origin.y, origin.z, velocity.x, velocity.y, velocity.z, yaw, pitch,
    duckFrac, stamina, Number(onGround), Number(onLadder), Number(surfing), waterLevel,
  ];
}

/** The first tick and value that is not `===`, or null. */
function firstDifference(room: BuiltRoom, replay: Replay, path: readonly number[][]): string | null {
  const player = new ReplayPlayer(room, replay);
  for (const [tick, live] of path.entries()) {
    if (!player.step()) return `over at ${tick}`;
    const at = stateOf(player.sandbox.player).findIndex((value, index) => value !== live[index]);
    if (at !== -1) return `tick ${tick}, value ${at}`;
  }
  return player.isOver ? null : 'goes on';
}

interface Played {
  readonly replay: Replay;
  readonly path: number[][];
  readonly seen: Seen;
  readonly clock: number;
  /** The ticks after the last one that began in the start. */
  readonly counted: number;
  readonly stages: number[];
}

/** Plays the course by hand, after a mess that must leave no trace in the run. */
function playCourse(room: BuiltRoom, movement: MovementSettings | null, tickRate: 64 | 128, seed: number): Played {
  let path: number[][] = [];
  let isFresh = false;
  let clock = 0;
  let counted = 0;
  const stages: number[] = [];
  const replays: Replay[] = [];
  const random = seededRandom(seed);
  const live = new LiveRun({
    map: { rooms: [room] },
    hands: { sensitivity: SENSITIVITY, tickRate },
    hashOf: () => HASH,
    events: {
      onPlace: ({ isSpawn }) => {
        isFresh ||= isSpawn;
      },
      onStage: (_, seconds) => stages.push(seconds * tickRate),
      onScore: ({ value }) => {
        clock = value * tickRate;
      },
      onReplay: (replay) => replays.push(replay),
    },
  });
  if (movement !== null) live.setMovement(movement);
  const { input } = live.sandbox.player;
  for (let tick = 0; tick < 300; tick++) {
    Object.assign(input, { back: random() < 0.6, left: random() < 0.5, jump: random() < 0.7, duck: random() < 0.3 });
    live.turn((random() - 0.5) * 90, (random() - 0.5) * 90);
    live.tick();
  }
  live.setCheckpoint();
  live.sandbox.reset('player');
  path = [];
  stages.length = 0;
  isFresh = false;
  const hands = new CourseHands(live, UNIT, random);
  for (let tick = 0; tick < MOST_SECONDS * tickRate && replays.length === 0; tick++) {
    hands.act();
    hands.keys.apply(live.sandbox.player);
    live.tick();
    counted = live.sandbox.run.phase === 'armed' ? 0 : counted + 1;
    path.push(stateOf(live.sandbox.player));
    if (isFresh) path = [];
    isFresh = false;
  }
  const [replay] = replays;
  const { x, y, z } = live.sandbox.player.origin;
  if (replay === undefined) throw new Error(`Never finished. At ${x} ${y} ${z}, ${JSON.stringify(hands.seen)}`);
  return { replay, path, seen: hands.seen, clock, counted, stages };
}

function versionIn(file: string, pattern: RegExp): string | undefined {
  return pattern.exec(readFileSync(file, 'utf8'))?.[1];
}

describe('the physics version', () => {
  it('is the one that is installed and the one this package asks for', () => {
    expect(versionIn('node_modules/@unsurf/cs-movement/package.json', /"version": "([^"]+)"/)).toBe(PHYSICS_VERSION);
    expect(versionIn('package.json', /"@unsurf\/cs-movement": "([^"]+)"/)).toBe(PHYSICS_VERSION);
  });
});

describe.each(TICK_RATES)('a run at %i ticks', (tickRate) => {
  it.each(MOVEMENTS)('plays back to exactly the same with %s movement', async (_, movement) => {
    const room = buildRoom(REPLAY_ROOM);
    const { replay, path, seen, clock, counted, stages } = playCourse(room, movement, tickRate, 5);
    expect(seen).toMatchObject({ water: true, ladder: true, ducked: true, teleports: 1, falls: 1, stages: 2 });
    expect(path.length).toBe(replay.header.ticks);
    // Also through the fall, the gate and the teleport.
    expect(clock).toBe(counted);
    // By way of the text, in a room that was built again.
    const decoded = await decodeReplay(await encodeReplay(replay));
    expect(decoded).toEqual(replay);
    const again = buildRoom(REPLAY_ROOM);
    expect(firstDifference(again, decoded, path)).toBeNull();
    const result = playReplay(again, decoded, { hash: HASH });
    expect(result).toMatchObject({ finished: true, ticks: clock, seconds: clock / tickRate, teleports: 1, falls: 1, stages });
    expect(result.firstTickRunning).toBe(replay.header.ticks - clock);
    expect(playReplay(room, replay, { hash: HASH }).checksum).toBe(result.checksum);
  });

  it.each([
    ['blocks and a ladder', HOP_ROOM],
    ['surf ramps', SURF_ROOM],
    ['one of everything', REPLAY_ROOM],
  ] as const)('plays back whatever random hands did over %s', async (_, definition: RoomDefinition) => {
    const total = { surf: 0, air: 0, teleports: 0 };
    for (const [name, movement] of MOVEMENTS) {
      for (let seed = 1; seed <= 4; seed++) {
        const random = seededRandom(seed);
        const recorder = new RunRecorder();
        let path: number[][] = [];
        let isFresh = true;
        const driver = new RunDriver({
          map: buildMap([definition]),
          unit: UNIT,
          tickRate,
          events: {
            onPlace: ({ isSpawn }) => {
              if (!isSpawn) return;
              recorder.restart();
              isFresh = true;
            },
            onTeleport: (worked) => {
              total.teleports += Number(worked);
            },
          },
        });
        driver.sandbox.overrideMovement(movement);
        driver.sandbox.reset('player');
        path = [];
        let keys = 0;
        for (let tick = 0; tick < 12 * tickRate && driver.sandbox.run.phase !== 'finished'; tick++) {
          // Forward most of the time, or they would never leave the start.
          if (tick % 40 === 0) keys = random() < 0.6 ? 1 | (random() < 0.5 ? 4 : 8) : Math.floor(random() * 128);
          const command = random() < 0.02 ? 128 : random() < 0.01 ? 256 : 0;
          const now = (random() < 0.2 ? keys ^ 16 : keys) | command;
          driver.turn((random() - 0.5) * 60.7, (random() - 0.5) * 60.7);
          isFresh = false;
          recorder.add(now, driver.view.takeTurn());
          driver.step(now);
          path.push(stateOf(driver.sandbox.player));
          total.surf += Number(driver.sandbox.player.surfing);
          total.air += Number(!driver.sandbox.player.onGround);
          if (isFresh) path = [];
        }
        const replay = recorder.finish({ map: definition.id, hash: HASH, tickRate, unit: UNIT, movement });
        if (replay === null) continue;
        const decoded = await decodeReplay(await encodeReplay(replay));
        expect(firstDifference(buildRoom(definition), decoded, path), `${name}, seed ${seed}`).toBeNull();
      }
    }
    expect(total.air).toBeGreaterThan(0);
    if (definition === SURF_ROOM) expect(total.surf).toBeGreaterThan(0);
    else expect(total.teleports).toBeGreaterThan(0);
  });
});

const about = { map: 'replay-course', hash: HASH, tickRate: 128, unit: UNIT } as const;

/** Forward for a while, with a teleport at the end. */
function shortReplay(ticks: number): Replay {
  const recorder = new RunRecorder();
  for (let tick = 0; tick < ticks; tick++) recorder.add(tick === 1 ? 129 : tick === ticks - 1 ? 257 : 1, { yaw: 0, pitch: 0 });
  const replay = recorder.finish(about);
  if (replay === null) throw new Error('Nothing was recorded.');
  return replay;
}

/** How far along the course the keys lead. */
function endOf(definition: RoomDefinition, replay: Replay): number {
  const player = new ReplayPlayer(buildRoom(definition), replay);
  while (player.step());
  return player.sandbox.player.origin.z;
}

describe('playReplay', () => {
  it('refuses another map and another physics', () => {
    const room = buildRoom(REPLAY_ROOM);
    const replay = shortReplay(10);
    expect(() => playReplay(room, replay, { hash: 'b'.repeat(64) })).toThrow('another version of this map');
    const old = { ...replay, header: { ...replay.header, physics: '0.6.3' } };
    expect(() => playReplay(room, old, { hash: HASH })).toThrow('another version of the physics');
  });

  it('says when the keys do not reach the finish, and stops at a limit', () => {
    const room = buildRoom(REPLAY_ROOM);
    const replay = shortReplay(100);
    expect(playReplay(room, replay, { hash: HASH })).toMatchObject({ finished: false, falls: 0 });
    expect(playReplay(room, replay, { hash: HASH, maxTicks: 5 })).toMatchObject({ finished: false, ticks: 0, firstTickRunning: null });
  });

  it('has no checkpoints in a map without them', () => {
    const without: RoomDefinition = { ...REPLAY_ROOM, checkpoints: false };
    expect(endOf(without, shortReplay(200))).toBeLessThan(-300);
    expect(endOf(REPLAY_ROOM, shortReplay(200))).toBeGreaterThan(-100);
  });

  it('counts the time between a walk into the start and a teleport back out of it', () => {
    const room = buildRoom(REPLAY_ROOM);
    const driver = new RunDriver({ map: { rooms: [room] }, unit: 1, tickRate: 128 });
    let ran = 0;
    const walk = (keys: number, until: () => boolean): void => {
      for (let tick = 0; tick < 2000 && !until(); tick++) {
        driver.step(keys);
        if (ran > 0 || driver.sandbox.run.phase === 'running') ran++;
      }
    };
    const { sandbox } = driver;
    walk(1, () => sandbox.run.phase === 'running' && sandbox.player.origin.z < -260);
    walk(128, () => sandbox.hasCheckpoint);
    walk(2, () => sandbox.run.phase === 'armed' && sandbox.player.origin.z > -150);
    driver.step(256);
    expect(sandbox.run).toMatchObject({ phase: 'running', teleports: 1 });
    expect(sandbox.run.ticks).toBe(ran + 1);
  });
});

describe('RunRecorder', () => {
  it('starts over, stops at the finish, and keeps nothing past the limit', () => {
    const recorder = new RunRecorder(3);
    const turn = { yaw: 1, pitch: 2 };
    recorder.add(1, turn);
    recorder.restart();
    expect([1, 2, 3].map((keys) => recorder.add(keys, turn))).toEqual([true, true, true]);
    expect(recorder.finish(about)?.keys).toEqual(Uint16Array.from([1, 2, 3]));
    expect(recorder.state).toBe('finished');
    expect(recorder.finish(about)).toBeNull();
    recorder.restart();
    expect([1, 2, 3, 4, 5].map((keys) => recorder.add(keys, turn))).toEqual([true, true, true, false, true]);
    expect(recorder.state).toBe('too-long');
    expect(recorder.finish(about)).toBeNull();
  });
});

describe('LiveRun', () => {
  /** Straight ahead from the start to the finish. */
  const DASH: RoomDefinition = {
    ...PLAIN_ROOM,
    score: 'time',
    build: (builder) => {
      PLAIN_ROOM.build(builder);
      builder.zone('start', [-100, 0, -100], [100, 100, 100]);
      builder.zone('finish', [-100, 0, -500], [100, 100, -400]);
    },
  };

  /** Counts what comes out of walking to the finish, back into the start and to the finish again. */
  function walkTwice(hash: string | undefined): { scores: number; replays: number; unkept: number } {
    const count = { scores: 0, replays: 0, unkept: 0 };
    const live = new LiveRun({
      map: buildMap([DASH]),
      hands: { sensitivity: 1, tickRate: 64 },
      hashOf: () => hash,
      events: {
        onScore: () => count.scores++,
        onReplay: () => count.replays++,
        onUnkept: () => count.unkept++,
      },
    });
    const { player } = live.sandbox;
    for (const [forward, until] of [[true, -450], [false, 0], [true, -450]] as const) {
      Object.assign(player.input, { forward, back: !forward });
      for (let tick = 0; tick < 400 && (forward ? player.origin.z > until : player.origin.z < until); tick++) live.tick();
    }
    expect(live.sandbox.run.phase).toBe('finished');
    return count;
  }

  it('has a replay for every score, and one of each for every time on the spawn', () => {
    expect(walkTwice(HASH)).toEqual({ scores: 1, replays: 1, unkept: 0 });
    expect(walkTwice(undefined)).toEqual({ scores: 0, replays: 0, unkept: 1 });
  });

  it('starts over when the hands or the movement change', () => {
    const live = new LiveRun({ map: buildMap([REPLAY_ROOM]), hands: { sensitivity: 1, tickRate: 64 }, hashOf: () => HASH });
    const start = live.sandbox.player.origin.z;
    const walk = (): void => {
      live.sandbox.player.input.forward = true;
      for (let tick = 0; tick < 40; tick++) live.tick();
      expect(live.sandbox.player.origin.z).toBeLessThan(start);
    };
    walk();
    live.setHands({ sensitivity: 1, tickRate: 64 });
    expect(live.sandbox.player.origin.z).toBeLessThan(start);
    live.setHands({ sensitivity: 2, tickRate: 64 });
    expect(live.sandbox.player.origin.z).toBe(start);
    walk();
    live.setHands({ sensitivity: 2, tickRate: 128 });
    expect(live.sandbox.player.origin.z).toBe(start);
    walk();
    live.setMovement(STOCK_MOVEMENT);
    expect(live.sandbox.player.origin.z).toBe(start);
  });

  it('knows every key a replay can hold', () => {
    expect(ALL_KEYS).toBe(511);
  });
});
