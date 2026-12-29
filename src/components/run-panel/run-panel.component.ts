import type { KeptRun, Runs } from '../../lib/game/run-shelf';
import { FILE_ENDING } from '../../lib/replay/replay.config';
import { button, el } from '../../utils/dom';
import { seconds } from '../../utils/format';
import { RUN_TEXT } from './run-panel.config';
import type { RunPanelHandlers } from './run-panel.types';

/** The runs of the map in the menu: watch, share and open them. */
export class RunPanel {
  readonly root: HTMLElement;
  private readonly list = el('div', 'run-list');
  private readonly handlers: RunPanelHandlers;

  constructor(handlers: RunPanelHandlers) {
    this.handlers = handlers;
    const picker = el('input');
    picker.type = 'file';
    picker.accept = `${FILE_ENDING},application/json`;
    picker.hidden = true;
    picker.addEventListener('change', () => {
      const file = picker.files?.[0];
      // So that the same file can be picked again.
      picker.value = '';
      if (file !== undefined) handlers.onOpen(file);
    });
    this.root = el('section', 'runs', this.list, button('small', RUN_TEXT.open, () => picker.click()), picker);
  }

  /** `hasCheckpoints` where runs with and without teleports are different things. */
  show({ pro, tp, last }: Runs, hasCheckpoints: boolean): void {
    this.list.replaceChildren(
      ...(pro === null ? [] : [this.row(hasCheckpoints ? RUN_TEXT.bestPro : RUN_TEXT.best, pro)]),
      ...(tp === null ? [] : [this.row(RUN_TEXT.bestTp, tp)]),
      ...(last === null || last === pro || last === tp ? [] : [this.row(RUN_TEXT.last, last)]),
    );
  }

  private row(name: string, run: KeptRun): HTMLElement {
    const { onWatch, onCopy, onSave } = this.handlers;
    return el(
      'div',
      'run',
      el('span', '', `${name} ${seconds(run.result.seconds)} s`),
      button('small', RUN_TEXT.watch, () => onWatch(run)),
      button('small', RUN_TEXT.copy, () => onCopy(run)),
      button('small', RUN_TEXT.save, () => onSave(run)),
    );
  }
}
