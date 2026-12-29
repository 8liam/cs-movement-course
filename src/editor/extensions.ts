import { BASE_LAYERS } from '../lib/editor-view/base-layers';
import { copyHandles, copyLayer } from '../lib/editor-view/copy-preview';
import { cornerTool } from '../lib/editor-view/corner-tool';
import { holeHandles } from '../lib/editor-view/hole-handles';
import { measureTool } from '../lib/editor-view/measure-tool';
import { moveHandles } from '../lib/editor-view/move-handles';
import { moverHandles } from '../lib/editor-view/mover-handles';
import { wayLayer } from '../lib/editor-view/mover-layer';
import { rampHandles } from '../lib/editor-view/ramp-handles';
import { selectTool } from '../lib/editor-view/select-tool';
import { sizeHandles } from '../lib/editor-view/size-handles';
import { stuckLayer } from '../lib/editor-view/stuck-layer';
import { textTool } from '../lib/editor-view/text-tool';
import { turnHandles } from '../lib/editor-view/turn-handles';
import { warningLayer } from '../lib/editor-view/warning-layer';
import { zoneTools } from '../lib/editor-view/zone-tool';
import { copyPanel, cornerPanel, lineUpPanel, platformPanel } from './build-panels';
import { buildCommands } from './commands/build-commands';
import { changeCommands } from './commands/change-commands';
import { drawCommands } from './commands/draw-commands';
import { viewCommands } from './commands/view-commands';
import type { EditorExtensions } from './extensions.types';
import { PANELS } from './panels';
import { publishCommands, publishPanel } from './publish';

/**
 * Everything the editor can do beyond holding a map. To add a tool, a handle, something that is drawn, a
 * command or a panel, write it in a file of its own and put it in here. See docs/editor-code.md.
 */
export const EXTENSIONS: EditorExtensions = {
  tools: [selectTool, cornerTool, measureTool, ...zoneTools, textTool],
  handles: [moveHandles, sizeHandles, turnHandles, rampHandles, moverHandles, holeHandles, copyHandles],
  layers: [wayLayer, ...BASE_LAYERS, warningLayer, stuckLayer, copyLayer],
  commands: [viewCommands, changeCommands, buildCommands, drawCommands, publishCommands],
  panels: [...PANELS, platformPanel, copyPanel, lineUpPanel, cornerPanel, publishPanel],
};
