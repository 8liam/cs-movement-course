import { relative, sep } from 'node:path';
import type { ViteDevServer } from 'vite';
import { CONFIG_FILE } from '../lib/course-config/course-config.config';
import { MAPS_FOLDER } from '../lib/map-folder/map-folder.config';
import type { MapFolder } from '../lib/map-folder/map-folder.types';
import { idOfFile } from '../lib/map-folder/map-id';
import { STORE_EVENTS } from '../lib/map-store/map-store.config';
import type { MapEvent } from '../lib/map-store/map-store.schema';
import { SETTLE_TIME } from './vite.config';

export interface MapWatch {
  /** Something was changed through the endpoint. Tells all pages. */
  tell(event: MapEvent, revision: string | null): void;
}

/** Tells the pages when files change on the disk, and `onSettled` when the changes are over. */
export async function watchMaps(server: ViteDevServer, root: string, folder: MapFolder, onSettled: () => Promise<void>): Promise<MapWatch> {
  /** What the pages know already. A change that was made through the endpoint is seen on the disk as well. */
  const known = new Map<string, string>();
  const changed = new Set<string>();
  let timer: NodeJS.Timeout | undefined;

  const list = await folder.list();
  if (list.ok) for (const { id, revision } of list.value) known.set(id, revision);

  function tell(event: MapEvent, revision: string | null): void {
    if (revision === null) known.delete(event.id);
    else known.set(event.id, revision);
    server.ws.send(STORE_EVENTS.map, event);
  }

  async function settle(): Promise<void> {
    const ids = [...changed];
    changed.clear();
    for (const id of ids) {
      const found = await folder.load(id);
      const revision = found.ok ? found.value.revision : null;
      if (revision !== (known.get(id) ?? null)) tell({ id, by: null }, revision);
    }
    await onSettled();
    server.ws.send(STORE_EVENTS.problems, null);
  }

  server.watcher.on('all', (_event, path) => {
    const [first = '', name, ...deeper] = relative(root, path).split(sep);
    const isMap = first === MAPS_FOLDER && deeper.length === 0 && name !== undefined && !name.startsWith('.');
    const isFolder = first === MAPS_FOLDER && name === undefined;
    if (!isMap && !isFolder && (first !== CONFIG_FILE || name !== undefined)) return;
    const id = isMap ? idOfFile(name) : null;
    if (id !== null) changed.add(id);
    clearTimeout(timer);
    timer = setTimeout(() => {
      settle().catch((error: unknown) => server.config.logger.error(error instanceof Error ? error.message : String(error)));
    }, SETTLE_TIME);
  });

  return { tell };
}
