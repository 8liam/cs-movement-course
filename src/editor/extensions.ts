import { BASE_LAYERS } from '../lib/editor-view/base-layers';
import { moveHandles } from '../lib/editor-view/move-handles';
import { selectTool } from '../lib/editor-view/select-tool';
import { sizeHandles } from '../lib/editor-view/size-handles';
import { textTool } from '../lib/editor-view/text-tool';
import { turnHandles } from '../lib/editor-view/turn-handles';
import { warningLayer } from '../lib/editor-view/warning-layer';
import { zoneTools } from '../lib/editor-view/zone-tool';
import { changeCommands } from './commands/change-commands';
import { drawCommands } from './commands/draw-commands';
import { viewCommands } from './commands/view-commands';
import type { EditorExtensions } from './extensions.types';
import { PANELS } from './panels';

/**
 * Everything the editor can do beyond holding a map. To add a tool, a handle, something that is drawn, a
 * command or a panel, write it in a file of its own and put it in here. See docs/editor.md.
 */
export const EXTENSIONS: EditorExtensions = {
  tools: [selectTool, ...zoneTools, textTool],
  handles: [moveHandles, sizeHandles, turnHandles],
  layers: [...BASE_LAYERS, warningLayer],
  commands: [viewCommands, changeCommands, drawCommands],
  panels: PANELS,
};
