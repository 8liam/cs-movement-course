import { SYNC_TEXT } from './board.config';
import { BoardFolder } from './board-folder';
import { openBoardMaps } from './board-maps';

export interface OwnersSync {
  readonly paths: readonly string[];
  readonly notes: readonly string[];
}

/**
 * Writes down which account each new folder in `maps/` belongs to. `ask` gives the number that an account with
 * this name has now, or null when there is none. What is written down once is never changed here: a name that
 * somebody gave up may be the name of a stranger today.
 */
export async function syncOwners(root: string, ask: (owner: string) => Promise<number | null>): Promise<OwnersSync> {
  const folder = new BoardFolder(root);
  const known = await folder.owners();
  const paths: string[] = [];
  const notes: string[] = [];
  for (const { owner } of (await openBoardMaps(root)).owners) {
    if (known.has(owner)) continue;
    const id = await ask(owner);
    if (id === null) notes.push(SYNC_TEXT.noAccount(owner));
    else paths.push(await folder.writeOwner(owner, id));
  }
  return { paths, notes };
}
