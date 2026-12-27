import type { win32 } from 'node:path';
import { LIMITS } from '../lib/map-file/map-file.config';
import { idProblem } from '../lib/map-folder/map-id';
import { DEFAULTS, NAME_SUFFIX, TAKEN_NAMES } from './cli.config';

const MARKS = /\p{Mark}/gu;

/**
 * A title as a name that is good for a folder, a package and the id of a map alike: "Über Hop!" is uber-hop.
 * A title without any latin letter or digit gets a name that says nothing.
 */
export function slugOf(title: string): string {
  const slug = title
    .normalize('NFKD')
    .replaceAll(MARKS, '')
    .toLowerCase()
    .replaceAll(/['’]/g, '')
    .replaceAll(/[^a-z0-9]+/g, '-')
    .slice(0, LIMITS.id - NAME_SUFFIX.length)
    .replaceAll(/^-+|-+$/g, '');
  if (slug === '') return DEFAULTS.slug;
  return idProblem(slug) !== null || TAKEN_NAMES.includes(slug) ? slug + NAME_SUFFIX : slug;
}

/** "my-first-map" as someone would write it: "My first map". */
export function titleOf(name: string): string {
  const words = name.replaceAll(/[-_\s]+/g, ' ').trim().slice(0, LIMITS.title).trim();
  return words === '' ? DEFAULTS.title : words.charAt(0).toUpperCase() + words.slice(1);
}

export interface Place {
  readonly folder: string;
  readonly title: string;
}

/**
 * Where a project goes, for what someone typed as its folder. The last part may be a title. A folder that is
 * there already keeps its name, and so does a file, which is refused later.
 */
export function placeOf(typed: string, cwd: string, paths: typeof win32, isThere: (path: string) => boolean): Place {
  const path = paths.resolve(cwd, typed);
  const name = paths.basename(path);
  const folder = isThere(path) ? path : paths.join(paths.dirname(path), slugOf(name));
  return { folder, title: titleOf(name) };
}
