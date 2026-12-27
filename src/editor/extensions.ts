import { BASE_LAYERS } from '../lib/editor-view/base-layers';
import { moveHandles } from '../lib/editor-view/move-handles';
import { selectTool } from '../lib/editor-view/select-tool';
import { sizeHandles } from '../lib/editor-view/size-handles';
import { turnHandles } from '../lib/editor-view/turn-handles';
import { changeCommands } from './commands/change-commands';
import { viewCommands } from './commands/view-commands';
import type { EditorExtensions } from './extensions.types';

/**
 * Everything the editor can do beyond holding a map. To add a tool, a handle, something that is drawn, a
 * command or a panel, write it in a file of its own and put it in here. See docs/editor.md.
 */
export const EXTENSIONS: EditorExtensions = {
  tools: [selectTool],
  handles: [moveHandles, sizeHandles, turnHandles],
  layers: BASE_LAYERS,
  commands: [viewCommands, changeCommands],
  panels: [],
};
