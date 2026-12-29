import '@fontsource/barlow-condensed/latin-500.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '../client/client.css';
import './editor.css';
import { el } from '../utils/dom';
import type { EditorOptions } from '../workshop/editor.types';
import { LOAD_CHECKER } from './checker';
import { EDITOR_CLASSES, EDITOR_FONTS, SHELL_TEXT } from './editor.config';
import { EXTENSIONS } from './extensions';
import { Session } from './session';
import type { Workspace } from './workspace';

export { createBrowserChecker } from '../check/browser-checker';
export type { CheckAnswer, CheckOptions, CheckProgress, CheckRequest, Checker } from '../check/check.types';
export type { EditorOptions } from '../workshop/editor.types';
export type { LoadChecker } from '../lib/editor/person-check.types';
export type { MapEntry, MapStore, Revision, StoreFailure, StoreResult, StoredMap } from '../lib/map-store/map-store.types';
export { memoryStore } from '../lib/map-store/memory-store';
export type { MemoryStore, MemoryStoreOptions } from '../lib/map-store/memory-store';

/** An editor that is on the page. */
export interface Editor {
  /** What is open, for scripts and tests. Null while there is no map. */
  readonly workspace: Workspace | null;
  dispose(): void;
}

/**
 * Puts the editor on the page and opens a map of the store: the one with the id `open`, or the first. When
 * there is none, it asks what the first one should be. Changes are saved by themselves.
 */
export async function startEditor({ store, open, onOpen, loadChecker = LOAD_CHECKER, leaderboard = false, parent = document.body }: EditorOptions): Promise<Editor> {
  const root = el('div', EDITOR_CLASSES);
  parent.append(root);
  const session = new Session({ root, store, extensions: EXTENSIONS, loadChecker, repository: leaderboard === false ? null : leaderboard, ...(onOpen === undefined ? {} : { onOpen }) });
  const editor: Editor = {
    get workspace() {
      return session.workspace;
    },
    dispose: () => {
      session.dispose();
      root.remove();
    },
  };
  if (document.createElement('canvas').getContext('webgl2') === null) {
    root.append(el('main', 'ed-first', el('h1', '', SHELL_TEXT.noWebgl)));
    return editor;
  }
  // Signs and names are painted with this font, so it has to be there first. Without it another one will do.
  await Promise.all(EDITOR_FONTS.map((font) => document.fonts.load(font))).catch(() => []);
  await session.open(open);
  return editor;
}
