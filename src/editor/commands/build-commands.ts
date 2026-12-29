import { copyDesk } from '../../lib/editor/copy-plan';
import { cornerChoice } from '../../lib/editor/corner-choice';
import { asHull, mainWay } from '../../lib/editor/hull-shape';
import { platformClock } from '../../lib/editor/platform-clock';
import { chainRamp } from '../../lib/editor/ramp-numbers';
import { withThings } from '../../lib/editor/things';
import { CORNER_TOOL } from '../../lib/editor-view/corner-tool.config';
import { MEASURE_TOOL } from '../../lib/editor-view/measure-tool.config';
import type { Command } from '../../lib/editor-view/tool.types';
import type { Workbench } from '../extensions.types';
import { COMMAND_TEXT, STEPS } from './commands.config';
import { viewWays } from './view-ways';

/** What makes precise maps quicker to build. */
export function buildCommands({ editor, viewport, context, say }: Workbench): readonly Command[] {
  const chain = (keepsBend: boolean) => (): void => {
    const [thing, another] = editor.selected();
    if (another !== undefined || thing?.kind !== 'part' || thing.item.type !== 'ramp') {
      say(COMMAND_TEXT.chainNeedsRamp);
      return;
    }
    const { item } = thing;
    const result = editor.change(STEPS.chain, (map) => chainRamp(map, item, keepsBend));
    if (result.ok) viewport.reveal();
    else say(result.message);
  };
  const tool = (id: string) => (): void => context.useTool(viewport.tools.current.id === id ? undefined : id);
  const freeShape = (): void => {
    const shapes = editor.movable().flatMap((thing) => {
      const item = thing.kind === 'part' && thing.item.type !== 'hull' ? asHull(thing.item) : null;
      return item === null ? [] : [{ kind: 'part', item } as const];
    });
    if (shapes.length === 0) {
      say(COMMAND_TEXT.noBlock);
      return;
    }
    const result = editor.change(STEPS.freeShape, (map) => ({ map: withThings(map, shapes) }));
    if (!result.ok) say(result.message);
  };
  const newCorner = (): void => {
    const result = cornerChoice(editor).add();
    if (!result.ok) say(result.message);
    else context.useTool(CORNER_TOOL);
  };
  const copies = (): void => {
    const desk = copyDesk(editor);
    if (desk.plan !== null) {
      desk.set(null);
      return;
    }
    // Along the view, the way things are duplicated.
    const { up } = viewWays(viewport.camera);
    const { axis, way } = mainWay(up);
    const result = desk.open(axis, way[axis] < 0 ? -1 : 1);
    if (result.ok) context.useTool();
    else say(result.message);
  };
  const platforms = (): void => {
    const clock = platformClock(editor);
    if (clock.seconds > 0 || clock.isPlaying) clock.stopAt(0);
    else if (editor.map.parts.some(({ type }) => type === 'platform')) clock.play();
    else say(COMMAND_TEXT.noPlatform);
  };
  return [
    { id: 'chain', group: 'Change', does: 'Next ramp, right where this one ends', keys: [{ code: 'KeyN', shift: false }], run: chain(false) },
    { id: 'chain-bend', group: 'Change', does: 'The same with the same bend', keys: [{ code: 'KeyN', shift: true }], run: chain(true) },
    { id: 'copies', group: 'Change', does: 'Repeat it in a row, a circle or a spiral', keys: [{ code: 'KeyK' }], run: copies },
    { id: 'corners', group: 'Change', does: 'Move the corners of a block, a wedge or a free shape, or stop', keys: [{ code: 'KeyC' }], run: tool(CORNER_TOOL) },
    { id: 'corner-new', group: 'Change', does: 'New corner on it', keys: [{ code: 'KeyV' }], run: newCorner },
    { id: 'free-shape', group: 'Change', does: 'Turn a block or a wedge into a free shape, the same solid', run: freeShape },
    { id: 'platforms', group: 'Look around', does: 'Let the platforms move, or stop them', keys: [{ code: 'KeyO' }], run: platforms },
    { id: 'measure', group: 'Look around', does: 'Measure from one point to another, or stop', keys: [{ code: 'KeyG' }], run: tool(MEASURE_TOOL) },
  ];
}
