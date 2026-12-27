import { fromReplayFile } from '../replay/replay-codec';

const FILES = import.meta.glob<string>('../../../fixtures/runs/*.json', { query: '?raw', import: 'default', eager: true });

/** The encoded run of every file in `fixtures/runs`, by the id of its map. The check found them. */
export const FIXTURE_RUNS: ReadonlyMap<string, string> = new Map(
  Object.entries(FILES).map(([path, text]) => [path.replace(/^.*\/|\.replay\.json$/g, ''), fromReplayFile(text)]),
);
