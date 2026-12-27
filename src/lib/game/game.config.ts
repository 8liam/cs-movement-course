import { FILE_ENDING } from '../replay/replay.config';

/** After the # of an address: a run to watch, as text. */
export const RUN_IN_ADDRESS = 'run=';
/** How long a saved file stays in memory for the browser to fetch. */
export const REVOKE_MS = 10_000;

/** The id of a map comes from the file of a stranger, so only plain characters of it are used. */
export function fileNameOf(map: string, ticks: number): string {
  return `${map.replace(/[^\w-]+/g, '-').slice(0, 64)}-${ticks}${FILE_ENDING}`;
}
