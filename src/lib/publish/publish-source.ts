import * as z from 'zod/mini';
import type { Board } from '../../board/board-file';
import { mapNameSchema } from '../../board/board-file';
import { nameOf, readName } from '../../board/board-map';
import type { BoardMap } from '../../board/board-map';
import { createBoardSource, openRepository } from '../../board/board-source';
import type { Fetch } from '../../board/board-source';
import { runsOn } from '../../board/map-version';
import { layMap } from '../map-file/lay-map';
import { LIMITS } from '../map-file/map-file.config';
import type { MapFile } from '../map-file/map-file.types';
import { mapHash } from '../map-file/map-hash';
import { readMap } from '../map-file/read-map';
import { writeMap } from '../map-file/write-map';
import { MAPS_FOLDER } from '../map-folder/map-folder.config';
import { LIST_FILE, LIST_LIMITS, LIST_VERSION } from './publish.config';

const listSchema = z.object({
  version: z.literal(LIST_VERSION),
  maps: z.array(z.object({ map: mapNameSchema })).check(z.maxLength(LIST_LIMITS.maps)),
});

/** What the repository has of a map that is there. */
export interface Published {
  /** Null while its board is not made yet, for boards without a number, and when nobody answers. */
  readonly version: number | null;
  /** On its board. */
  readonly runs: number;
  /** Is it in the list that sites read? That is made a few minutes after a map is merged. */
  readonly isListed: boolean;
}

/**
 * How the map here stands to the one in the repository.
 * new: there is none with this name. same: nothing changed. looks: it plays the same, so the board stays.
 * plays: it plays in another way, so it is a new version. broken: the file there can not be read.
 * taken: the same map has a board under another name, and the check refuses it. offline: nobody knows.
 */
export type Standing =
  | { readonly kind: 'new'; readonly others: readonly string[] }
  | ({ readonly kind: 'same' | 'looks' | 'plays' } & Published)
  | { readonly kind: 'broken' | 'offline' }
  | { readonly kind: 'taken'; readonly by: string };

export interface PublishSource {
  standing(name: BoardMap, map: MapFile): Promise<Standing>;
}

/** The board of another map that has the very same hash, when that keeps this one out. A closed one of the same person does not. */
function takenBy(board: Board | null, { owner, id }: BoardMap): string | null {
  const other = board === null ? null : readName(board.map);
  if (board === null || other === null || (other.owner === owner && (other.id === id || !board.isOpen))) return null;
  return board.map;
}

/** Looks a map up in the repository that is written as `owner/repository`. Never throws. */
export function createPublishSource(repository: string, ask?: Fetch): PublishSource {
  const files = openRepository(repository, ask);
  const boards = createBoardSource(repository, ask);
  const boardOf = async (hash: string): Promise<Board | null> => {
    const found = await boards.board(hash);
    return found.ok ? found.value : null;
  };

  return {
    standing: async (name, map) => {
      const hash = mapHash(layMap(map, name.id));
      const [file, list, own] = await Promise.all([
        files.text(`${MAPS_FOLDER}/${nameOf(name)}`, LIMITS.file),
        files.json(LIST_FILE, LIST_LIMITS.file, listSchema),
        boardOf(hash),
      ]);
      const by = takenBy(own, name);
      if (by !== null) return { kind: 'taken', by };
      const listed = list.ok ? list.value.maps.map((entry) => entry.map) : [];
      if (!file.ok) {
        if (file.reason !== 'missing') return { kind: file.reason };
        const others = listed.flatMap((entry) => {
          const other = readName(entry);
          return other?.owner === name.owner ? [other.id] : [];
        });
        return { kind: 'new', others };
      }
      const reading = readMap(file.value);
      if (!reading.ok) return { kind: 'broken' };
      const there = mapHash(layMap(reading.map, name.id));
      const board = there === hash ? own : await boardOf(there);
      const isSameText = writeMap(reading.map) === writeMap(map);
      return {
        kind: there !== hash ? 'plays' : isSameText ? 'same' : 'looks',
        version: board?.mapVersion ?? null,
        runs: board === null ? 0 : runsOn(board),
        isListed: listed.includes(nameOf(name)),
      };
    },
  };
}
