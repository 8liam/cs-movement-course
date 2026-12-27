import type { Handle, HandleSource, Layer, Tool, ToolContext, ToolFactory } from './tool.types';

export interface ToolSet {
  /** The first one is used when no other is. */
  readonly tools: readonly ToolFactory[];
  readonly handles: readonly HandleSource[];
  readonly layers: readonly Layer[];
}

/** All tools of the editor, and the one in use. */
export class ToolBox {
  readonly tools: readonly Tool[];
  readonly layers: readonly Layer[];
  private readonly context: ToolContext;
  private readonly sources: readonly HandleSource[];
  private inUse: Tool;

  constructor(context: ToolContext, { tools, handles, layers }: ToolSet) {
    this.context = context;
    this.sources = handles;
    this.layers = layers;
    this.tools = tools.map((make) => make(context, () => this.handles()));
    const [first] = this.tools;
    if (first === undefined) throw new Error('An editor needs at least one tool.');
    this.inUse = first;
  }

  get current(): Tool {
    return this.inUse;
  }

  /** Puts another tool in the hand. Without an id it is the first one. False when there is none like that. */
  use(id?: string): boolean {
    const next = id === undefined ? this.tools[0] : this.tools.find((tool) => tool.id === id);
    if (next === undefined) return false;
    if (next !== this.inUse) {
      const last = this.inUse;
      this.inUse = next;
      last.stop?.();
      next.start?.();
      this.context.redraw();
    }
    return true;
  }

  private handles(): readonly Handle[] {
    return this.sources.flatMap((source) => source(this.context));
  }
}
