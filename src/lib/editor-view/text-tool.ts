import type { MapSign } from '../map-file/map-file.types';
import { addItems } from '../editor/commands';
import type { Items } from '../editor/commands';
import { newItem } from '../editor/new-items';
import { DRAW_TEXT, SEEN_FROM } from './draw-tools.config';
import { placeOf } from './draw-spot';
import { outlineOf } from './outline';
import type { Pen } from './pen';
import type { Pointer, Tool, ToolContext, ToolFactory } from './tool.types';
import { COLOURS, STEP_NAMES, TEXT_TOOL } from './view.config';

/** Puts text on the floor or the wall that is clicked. */
class TextTool implements Tool {
  readonly id = TEXT_TOOL;
  readonly name = DRAW_TEXT.tool;
  readonly isInBar = false;
  private readonly context: ToolContext;
  private shown: MapSign | null = null;

  constructor(context: ToolContext) {
    this.context = context;
  }

  hint(): string {
    return DRAW_TEXT.text;
  }

  hover(pointer: Pointer | null): string {
    this.shown = pointer === null ? null : (this.signAt(pointer)?.signs[0] ?? null);
    return 'text';
  }

  press(pointer: Pointer): null {
    const { context } = this;
    const items = this.signAt(pointer);
    if (items === null) {
      context.say(DRAW_TEXT.noSurface);
      return null;
    }
    const result = context.editor.change(STEP_NAMES.addText, (map) => addItems(map, items));
    if (result.ok) context.useTool();
    else context.say(result.message);
    return null;
  }

  key({ code }: KeyboardEvent): boolean {
    if (code !== 'Escape') return false;
    this.context.useTool();
    return true;
  }

  draw(pen: Pen): void {
    if (this.shown !== null) pen.lines(outlineOf({ kind: 'sign', item: this.shown }), { colour: COLOURS.selected, width: 2 });
  }

  stop(): void {
    this.shown = null;
  }

  private signAt(pointer: Pointer): Items | null {
    const { editor, camera, hitsAt } = this.context;
    const hit = hitsAt(pointer).find(({ thing }) => thing.kind === 'part');
    if (hit === undefined) return null;
    const { normal } = hit;
    const kind = Math.abs(normal[1]) >= Math.max(Math.abs(normal[0]), Math.abs(normal[2])) ? 'floor-sign' : 'wall-sign';
    // From above a wall is only a line, and from the side a floor is.
    if (camera.isFlat && kind !== SEEN_FROM[camera.mode]) return null;
    return newItem(editor.map, kind, { at: placeOf(camera, pointer, hit), normal, yaw: camera.yaw }, editor.grid);
  }
}

export const textTool: ToolFactory = (context) => new TextTool(context);
