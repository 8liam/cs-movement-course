import { CopyPanel } from '../components/editor/copy-panel/copy-panel.component';
import { CornerPanel } from '../components/editor/corner-panel/corner-panel.component';
import { LineUpPanel } from '../components/editor/line-up-panel/line-up-panel.component';
import { PlatformPanel } from '../components/editor/platform-panel/platform-panel.component';
import { CORNER_TOOL } from '../lib/editor-view/corner-tool.config';
import type { Panel, PanelSource } from './extensions.types';

/** A panel that shows itself again after every change of the selection or the map. */
function shown(panel: { readonly root: HTMLElement; show(): void }): Panel {
  panel.show();
  return { root: panel.root, update: () => panel.show() };
}

/** The corner that is chosen on a free shape. */
export const cornerPanel: PanelSource = {
  id: 'corners',
  place: 'above',
  make: ({ editor, viewport, say, note, run }) => shown(new CornerPanel({
    editor,
    say,
    onNote: note,
    isEditing: () => viewport.tools.current.id === CORNER_TOOL,
    onToggle: () => run('corners'),
    onAdd: () => run('corner-new'),
  })),
};

/** The numbers of a row, while one is planned. */
export const copyPanel: PanelSource = {
  id: 'copies',
  place: 'above',
  make: ({ editor, context, say, note }) => shown(new CopyPanel({ editor, say, onNote: note, onPlan: context.redraw })),
};

/** The time that the platforms in the picture are at. */
export const platformPanel: PanelSource = {
  id: 'platforms',
  place: 'above',
  make: ({ editor, context }) => shown(new PlatformPanel(editor, context.redraw)),
};

/** For several things at once. */
export const lineUpPanel: PanelSource = {
  id: 'line-up',
  place: 'above',
  make: ({ editor, say, note }) => shown(new LineUpPanel({ editor, say, onNote: note })),
};
