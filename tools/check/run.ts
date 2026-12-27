/**
 * Searches runs through the maps in `fixtures/maps` with real threads. By itself it takes less than a minute.
 * `--maps all --seeds 1,2,3 --patience 180 --hard` is what the numbers in docs/check.md come from, `--save` writes fixtures/runs.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { bundleCheck } from '../../src/lib/testing/check-bundle.ts';
import { DEFAULTS, NEEDED, QUICK_MAPS, RUNS_FOLDER } from './check.config.ts';

const { values } = parseArgs({
  options: {
    maps: { type: 'string', default: QUICK_MAPS.join() },
    seeds: { type: 'string', default: DEFAULTS.seeds },
    ticks: { type: 'string', default: DEFAULTS.ticks },
    threads: { type: 'string', default: DEFAULTS.threads },
    patience: { type: 'string', default: DEFAULTS.patience },
    hard: { type: 'boolean', default: false },
    save: { type: 'boolean', default: false },
  },
});

const bundle = await bundleCheck({ tries: resolve(import.meta.dirname, 'try-map.ts') });
try {
  const tries: typeof import('./try-map.ts') = await import(bundle.urlOf('tries').href);
  const names = values.maps === 'all' ? tries.MAPS : values.maps.split(',');
  const missing = new Set<string>();
  console.log('| Map | Seed | Answer | Stages found (s) | Seconds | Time of the run | How hard |\n| --- | --- | --- | --- | --- | --- | --- |');
  for (const name of names) {
    for (const seed of values.seeds.split(',').map(Number)) {
      const tickRate = values.ticks === '128' ? 128 : 64;
      // One after the other, or they would take the time of each other.
      const { answer, joinedAfter, provenAfter, seconds, file } = await tries.tryMap({
        thread: bundle.thread, name, seed, tickRate, patience: Number(values.patience), threads: Number(values.threads), measures: values.hard,
      });
      const words: unknown[] = [name, seed, answer.kind, joinedAfter?.toFixed(1) ?? '', (provenAfter ?? seconds).toFixed(1)];
      if (answer.kind === 'proven') {
        const shares = answer.measures.map(({ hardness, worked, tries: all }) => `${hardness} ${(worked / Math.max(1, all)).toFixed(3)}`);
        words.push((answer.proof.ticks / tickRate).toFixed(2), shares.length === 0 ? '' : `${shares.join(', ')} (${seconds.toFixed(0)} s)`);
      } else words.push('', answer.kind === 'open' ? `stage ${answer.stuck.map(({ stage }) => stage + 1).join(', ')}` : answer.message);
      console.log(`| ${words.join(' | ')} |`);
      if (answer.kind !== 'proven' && NEEDED.includes(name)) missing.add(name);
      if (file === null || !values.save) continue;
      const folder = resolve(import.meta.dirname, '../..', RUNS_FOLDER);
      await mkdir(folder, { recursive: true });
      await writeFile(join(folder, `${name}.replay.json`), file);
    }
  }
  if (missing.size > 0) {
    console.error(`No run was found for ${[...missing].join(', ')}.`);
    process.exitCode = 1;
  }
} finally {
  await bundle.remove();
}
