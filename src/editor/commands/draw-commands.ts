import { TEXT_TOOL, ZONE_TOOL } from '../../lib/editor-view/view.config';
import type { Command } from '../../lib/editor-view/tool.types';
import type { Workbench } from '../extensions.types';

/** Takes the tools that draw. */
export function drawCommands({ editor, context }: Workbench): readonly Command[] {
  return [
    {
      id: 'draw-zone', group: 'Change', does: 'Draw a stage, or the start or the finish when there is none', keys: [{ code: 'KeyZ', shift: false }],
      run: () => {
        const there = new Set(editor.map.zones.map(({ type }) => type));
        context.useTool(ZONE_TOOL + (there.has('start') ? (there.has('finish') ? 'stage' : 'finish') : 'start'));
      },
    },
    { id: 'draw-text', group: 'Change', does: 'Write on a floor or a wall', keys: [{ code: 'KeyT' }], run: () => context.useTool(TEXT_TOOL) },
  ];
}
