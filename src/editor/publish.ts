import { PublishPanel } from '../components/editor/publish-panel/publish-panel.component';
import type { Command } from '../lib/editor-view/tool.types';
import { ZONE_TOOL } from '../lib/editor-view/view.config';
import { createPublishSource } from '../lib/publish/publish-source';
import { loadSaved, storeSaved } from '../lib/storage/storage';
import { el } from '../utils/dom';
import { CHECK_PANEL, PUBLISH_PANEL, WARNINGS_PANEL } from './editor.config';
import type { PanelSource, Workbench } from './extensions.types';

/** Without a repository there is no command either, so the help does not name it. */
export function publishCommands({ repository, openPanel }: Workbench): readonly Command[] {
  if (repository === null) return [];
  return [{ id: 'publish', group: 'Map', does: 'Publish the map, for everybody to play', keys: [{ code: 'KeyU' }], run: () => openPanel(PUBLISH_PANEL) }];
}

export const publishPanel: PanelSource = {
  id: PUBLISH_PANEL,
  place: 'picture',
  make: ({ id, editor, check, repository, context, play, openPanel }) => {
    if (repository === null) {
      const root = el('div');
      root.hidden = true;
      return { root };
    }
    const panel = new PublishPanel({
      id,
      repository,
      source: createPublishSource(repository),
      mapOf: () => editor.map,
      check,
      isMac: navigator.userAgent.includes('Mac'),
      login: () => loadSaved().login,
      onLogin: (login) => storeSaved({ ...loadSaved(), login }),
      copy: (text) => navigator.clipboard.writeText(text),
      onAction: (action) => {
        if (action === 'draw-start') context.useTool(`${ZONE_TOOL}start`);
        else if (action === 'draw-finish') context.useTool(`${ZONE_TOOL}finish`);
        else if (action === 'play') play('spawn');
        else openPanel(action === 'check' ? CHECK_PANEL : WARNINGS_PANEL);
      },
    });
    return { root: panel.root, open: () => panel.open(), dispose: () => panel.dispose() };
  },
};
