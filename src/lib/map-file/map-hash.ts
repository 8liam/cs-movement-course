import type { Brush } from '@unsurf/cs-movement';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import type { Box } from '../geometry/geometry.types';
import type { BuiltRoom } from '../map/map.types';
import { DEFAULT_TICK_RATE } from '../room/room.config';
import { MOVERS_VERSION } from '../movers/movers.config';
import type { Spawn } from '../room/room.types';
import { tickRateOf } from '../room/tick-rate';
import { PHYSICS_VERSION, RULES_VERSION } from '../sandbox/sandbox.config';
import { HASH_VERSION } from './map-file.config';

/** What plays the map. */
interface Versions {
  readonly physics: string;
  readonly rules: number;
}

const INSTALLED: Versions = { physics: PHYSICS_VERSION, rules: RULES_VERSION };

type Word = string | number | boolean;

/** Numbers are written as JavaScript does: the shortest text that reads back as the same number. */
function line(...words: readonly Word[]): string {
  return words.join(' ');
}

function boxWords({ min, max }: Box): Word[] {
  return [...min, ...max];
}

function spawnWords({ at, yaw, pitch }: Required<Spawn>): Word[] {
  return [...at, yaw, pitch];
}

function brushLine(name: string, { min, max, planes }: Brush): string {
  const words: Word[] = [name, min.x, min.y, min.z, max.x, max.y, max.z];
  for (const { normal, dist } of planes) words.push(normal.x, normal.y, normal.z, dist);
  return line(...words);
}

/** Zones of one kind do the same, so their order says nothing. */
function zoneLines(name: string, zones: readonly Box[]): string[] {
  return zones.map((zone) => line(name, ...boxWords(zone))).toSorted();
}

/** The text that is hashed: everything that decides how a run goes, one thing on a line, and nothing else. */
export function hashInput({ definition, spawn, solids, ladders, water, platforms, boosters, zones, stages, bounds }: BuiltRoom, { physics, rules }: Versions = INSTALLED): string {
  const { settings, score, prespeed, checkpoints = false, killY, lowest = killY } = definition;
  const tickRate = tickRateOf(definition);
  const { airAccelerate, autobhop, bhopSpeedClamp, prestrafe, stamina, game = 'csgo' } = settings;
  return [
    line('hash', HASH_VERSION),
    line('physics', physics),
    line('rules', rules),
    line('movement', airAccelerate, autobhop, bhopSpeedClamp, prestrafe, stamina),
    // Only where it is another one, so that maps from before there was a choice keep their hash.
    ...(game === 'csgo' ? [] : [line('game', game)]),
    // Only where it is another one, so that maps from before 0.5.0 keep their hash.
    ...(tickRate === DEFAULT_TICK_RATE ? [] : [line('tickRate', tickRate)]),
    line('score', score),
    line('prespeed', prespeed ?? 'none'),
    line('checkpoints', checkpoints),
    line('killY', killY),
    // It only counts before the first stage.
    line('fallsBelow', stages.length === 0 ? killY : lowest),
    line('spawn', ...spawnWords(spawn)),
    ...solids.map(({ brush }) => brushLine('solid', brush)),
    ...ladders.map(({ brush }) => brushLine('ladder', brush)),
    ...water.map(({ brush }) => brushLine('water', brush)),
    // Nothing for a map without them, so that all maps from before 0.6.0 keep their hash.
    ...(platforms.length + boosters.length === 0 ? [] : [line('movers', MOVERS_VERSION)]),
    ...platforms.map(({ brush, travel, seconds, wait, offset }) => `${brushLine('platform', brush)} ${line('by', ...travel, seconds, wait, offset)}`),
    ...boosters.map(({ brush, push, speed }) => `${brushLine('booster', brush)} ${line('by', ...push, speed)}`),
    ...zoneLines('start', zones.start),
    ...stages.map(({ zone, spawn: back, lowest: low, isWarp = false }) =>
      line('stage', ...boxWords(zone), ...spawnWords(back), low, isWarp),
    ),
    ...zoneLines('finish', zones.finish),
    ...zoneLines('reset', zones.reset),
    // Leaving over the top is allowed, and there is no way out through the bottom.
    line('edge', bounds.min[0], bounds.min[2], bounds.max[0], bounds.max[2]),
  ].join('\n');
}

/** Names one version of a map as it is played. Replays and boards belong to it. */
export function mapHash(room: BuiltRoom): string {
  return bytesToHex(sha256(utf8ToBytes(hashInput(room))));
}
