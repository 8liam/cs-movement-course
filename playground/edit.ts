import { memoryStore, startEditor } from '../src/editor/editor';
import type { Editor, LoadChecker } from '../src/editor/editor';
import { emptyMap, writeMap } from '../src/index';
import type { MapFile } from '../src/index';
import { MODES } from '../src/lib/room/room.config';
import { PRETEND_STEP, SLOW_STEP } from '../src/lib/testing/pretend-checker.config';
import { z } from 'zod';
import { fixtureText } from './fixture-maps';
import { BOARD_QUERY, BROKEN_MAP, CHECKERS, CHECKER_QUERY, EDIT_STORAGE, FIELD, NEW_PREFIX, NO_MAPS } from './playground.config';

const savedSchema = z.record(z.string(), z.string());

/** Blocks in rows, as many as wanted, with some of everything else a mapper has. */
function fieldOf(count: number): MapFile {
  const map = emptyMap('bhop');
  const { columns, space, size, height, rise } = FIELD;
  const blocks = Array.from({ length: count }, (_, index): MapFile['parts'][number] => {
    const [across, up, along] = [((index % columns) - (columns - 1) / 2) * space, Math.floor(index / columns) * rise, -1200 - Math.floor(index / columns) * space];
    return { id: `field-${index + 1}`, type: 'block', min: [across - size / 2, up, along - size / 2], max: [across + size / 2, up + height, along + size / 2] };
  });
  return { ...map, title: `${count} blocks`, parts: [...map.parts, ...blocks] };
}

async function firstText(id: string): Promise<Readonly<Record<string, string>>> {
  if (id === NO_MAPS) return {};
  if (id === BROKEN_MAP) return { [id]: writeMap(emptyMap('bhop')).replace('"type": "block"', '"type": "blok"') };
  const mode = MODES.find((name) => id === NEW_PREFIX + name);
  if (mode !== undefined) return { [id]: writeMap(emptyMap(mode)) };
  const count = Number(id);
  return { [id]: Number.isInteger(count) && count > 0 ? writeMap(fieldOf(count)) : await fixtureText(id) };
}

function wantedChecker(): { readonly loadChecker?: LoadChecker | null } {
  const wanted = new URLSearchParams(location.search).get(CHECKER_QUERY);
  if (wanted === CHECKERS.none) return { loadChecker: null };
  if (wanted !== CHECKERS.pretend && wanted !== CHECKERS.slow) return {};
  return {
    loadChecker: async () => {
      const { pretendChecker } = await import('../src/lib/testing/pretend-checker');
      return pretendChecker(wanted === CHECKERS.slow ? SLOW_STEP : PRETEND_STEP);
    },
  };
}

/** Opens a fixture in the editor. Saving works, but the file on the disk stays as it is. */
export async function editFixture(id: string): Promise<Editor> {
  const place = EDIT_STORAGE + id;
  const kept = savedSchema.safeParse(JSON.parse(sessionStorage.getItem(place) ?? 'null'));
  const store = memoryStore({
    maps: kept.success ? kept.data : await firstText(id),
    onChange: (maps) => sessionStorage.setItem(place, JSON.stringify(maps)),
  });
  // For the console, and for tests that play another program changing the file.
  Object.assign(window, { store });
  // The same address as in a project: /?edit=surf#my-map.
  const named = location.hash.slice(1);
  const list = await store.list();
  const isThere = list.ok && list.value.some((entry) => entry.id === named);
  addEventListener('hashchange', () => location.reload());
  return startEditor({
    store,
    ...wantedChecker(),
    leaderboard: new URLSearchParams(location.search).get(BOARD_QUERY) ?? false,
    ...(isThere ? { open: named } : {}),
    onOpen: (open) => {
      if (open !== null && open !== named) history.replaceState(null, '', `#${open}`);
    },
  });
}
