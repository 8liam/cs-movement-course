import './workshop.css';
import { startCourse } from '../client/client';
import type { RoomDefinition } from '../lib/room/room.types';
import { roomOf } from '../lib/map-file/lay-map';
import { readMap } from '../lib/map-file/read-map';
import { createHttpMapStore } from '../lib/map-store/http-map-store';
import type { HttpMapStore, HttpMapStoreOptions, Push } from '../lib/map-store/http-map-store';
import { STORE_EVENTS } from '../lib/map-store/map-store.config';
import type { FileNote } from '../lib/map-store/map-store.schema';
import { el } from '../utils/dom';
import type { EditorModule } from './editor.types';
import { PLAY_QUERY, SWITCH_KEY, WORKSHOP_CLASS, WORKSHOP_TEXT } from './workshop.config';

export interface WorkshopOptions extends Pick<HttpMapStoreOptions, 'token'> {
  readonly title: string;
  readonly leaderboard: string | false;
  /** Vite leaves it out when it may not push. */
  readonly push: Push | undefined;
  readonly loadEditor: () => Promise<EditorModule>;
}

const SILENT: Push = { on: () => undefined, off: () => undefined };

/** The list of files that can not be used. Empty and hidden when all is well. */
class ProblemList {
  readonly root = el('section');
  private readonly store: HttpMapStore;

  constructor(store: HttpMapStore) {
    this.store = store;
    this.root.role = 'status';
    this.root.hidden = true;
  }

  async refresh(): Promise<void> {
    const found = await this.store.problems();
    if (found.ok) this.show(found.value);
    else this.show([{ file: WORKSHOP_TEXT.offline, messages: found.reason === 'refused' ? found.messages : [] }]);
  }

  private show(notes: readonly FileNote[]): void {
    this.root.hidden = notes.length === 0;
    this.root.replaceChildren(
      el('h2', '', WORKSHOP_TEXT.problems),
      ...notes.flatMap(({ file, messages }) => [el('h3', '', file), el('ul', '', ...messages.map((message) => el('li', '', message)))]),
    );
  }
}

async function playableRooms(store: HttpMapStore): Promise<readonly RoomDefinition[]> {
  const list = await store.list();
  if (!list.ok) return [];
  const loaded = await Promise.all(list.value.map(({ id }) => store.load(id)));
  return loaded.flatMap((result) => {
    const reading = result.ok ? readMap(result.value.text) : null;
    return result.ok && reading?.ok === true ? [roomOf(result.value.id, reading.map)] : [];
  });
}

async function play({ title, leaderboard }: Pick<WorkshopOptions, 'title' | 'leaderboard'>, store: HttpMapStore, push: Push): Promise<void> {
  push.on(STORE_EVENTS.problems, () => location.reload());
  const rooms = await playableRooms(store);
  if (rooms.length === 0) document.body.append(el('p', '', WORKSHOP_TEXT.nothing));
  else await startCourse({ title, rooms, leaderboard });
}

/** Going back in the browser opens the map before. */
function showInAddress(id: string | null): void {
  const wanted = id === null ? '' : `#${id}`;
  if (location.hash === wanted) return;
  const address = location.pathname + location.search + wanted;
  // The first map of the page is no step away from it.
  if (location.hash === '') history.replaceState(null, '', address);
  else history.pushState(null, '', address);
}

/** Opens the map that the address names, like `/#second`, or else the first. */
async function edit(store: HttpMapStore, { loadEditor, leaderboard }: Pick<WorkshopOptions, 'loadEditor' | 'leaderboard'>): Promise<void> {
  const [editor, list] = await Promise.all([loadEditor(), store.list()]);
  const entries = list.ok ? list.value : [];
  const { id: open } = entries.find(({ id }) => id === location.hash.slice(1)) ?? entries[0] ?? {};
  // Another map in the address does not load the page by itself.
  addEventListener('hashchange', () => location.reload());
  await editor.startEditor({ store, leaderboard, parent: document.body, onOpen: showInAddress, ...(open === undefined ? {} : { open }) });
}

/**
 * The page while a project is worked on. The editor and the game are two addresses, so going from one to the
 * other leaves nothing behind, and the browser asks about what is not saved.
 */
export async function startWorkshop({ title, leaderboard, token, push = SILENT, loadEditor }: WorkshopOptions): Promise<void> {
  const store = createHttpMapStore({ token, push });
  // For the console of the browser, and for scripts that work with a project.
  Object.assign(window, { workshop: { store } });
  const isGame = new URLSearchParams(location.search).has(PLAY_QUERY);

  const other = el('a', '', isGame ? WORKSHOP_TEXT.toEditor : WORKSHOP_TEXT.toGame);
  other.href = isGame ? location.pathname : `?${PLAY_QUERY}`;
  // The map that is open stays the one it is about.
  other.addEventListener('click', () => (other.hash = location.hash));
  addEventListener('keydown', (event) => {
    if (event.code !== SWITCH_KEY || event.repeat) return;
    event.preventDefault();
    other.click();
  });

  const problems = new ProblemList(store);
  push.on(STORE_EVENTS.problems, () => void problems.refresh());
  document.body.append(el('aside', WORKSHOP_CLASS, problems.root, other));
  await Promise.all([problems.refresh(), isGame ? play({ title, leaderboard }, store, push) : edit(store, { loadEditor, leaderboard })]);
}
