import type { MapFile } from '../map-file/map-file.types';
import type { MapEditor } from './map-editor';
import { WARNING_TIMES } from './map-warnings.config';

/** Looks at the map again a moment after it changed, and never while something is dragged. */
export class RestLook {
  private readonly editor: MapEditor;
  private readonly work: (map: MapFile) => void;
  private readonly stop: () => void;
  private seen: MapFile | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** Milliseconds the last look took. */
  workMs = 0;

  constructor(editor: MapEditor, work: (map: MapFile) => void) {
    this.editor = editor;
    this.work = work;
    this.stop = editor.subscribe(({ map }) => {
      if (map) this.plan();
    });
  }

  dispose(): void {
    clearTimeout(this.timer);
    this.stop();
  }

  plan(): void {
    clearTimeout(this.timer);
    if (this.editor.isDragging) return;
    this.timer = setTimeout(() => this.look(), Math.min(WARNING_TIMES.most, Math.max(WARNING_TIMES.rest, this.workMs * WARNING_TIMES.share)));
  }

  look(): void {
    const { map, isDragging } = this.editor;
    // Letting go comes with a change, and that plans the next look.
    if (isDragging || map === this.seen) return;
    const start = performance.now();
    this.seen = map;
    this.work(map);
    this.workMs = performance.now() - start;
  }
}
