import { layMap } from '../../src/lib/map-file/lay-map';
import { mapHash } from '../../src/lib/map-file/map-hash';
import { FIXTURE_TEXTS, mustRead } from '../../src/lib/testing/map-files';
import type { Checks } from './browsers.types';
import { REPLAY_CHECKS } from './replay-checks';
import { RUN_CHECKS } from './run-checks';

const mapHashes: Checks = Object.fromEntries(
  [...FIXTURE_TEXTS].map(([id, text]) => [`map hash of ${id}`, () => mapHash(layMap(mustRead(text), id))]),
);

/** Everything that is compared. Add a group of checks here for something else that has to come out the same. */
export const CHECKS: Checks = { ...mapHashes, ...REPLAY_CHECKS, ...RUN_CHECKS };
