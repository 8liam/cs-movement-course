import { el } from '../utils/dom';
import type { EditorOptions } from './editor.types';

/** Stands in until there is an editor. See EDITOR_MODULE in src/vite/vite.config.ts. */
export function startEditor({ open, parent = document.body }: EditorOptions): void {
  const file = open === undefined ? 'a file in maps/' : `maps/${open}.json`;
  parent.append(
    el(
      'main',
      'cs-movement-editor-stub',
      el('h1', '', 'The editor is not here yet'),
      el('p', '', `Until it is, change ${file} in any text editor. Press F2 to play.`),
    ),
  );
}
