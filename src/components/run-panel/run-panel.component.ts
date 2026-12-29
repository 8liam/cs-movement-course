import type { KeptRun, Runs } from '../../lib/game/run-shelf';
import { FILE_ENDING } from '../../lib/replay/replay.config';
import { button, el, redraw } from '../../utils/dom';
import { seconds } from '../../utils/format';
import { RUN_TEXT } from './run-panel.config';
import type { RunPanelHandlers } from './run-panel.types';

/** The runs of the player in this map, in the menu, with everything that can be done with each. */
export class RunPanel {
  readonly root = el('section', 'part runs');
  /** Watches a run that somebody else saved. It needs no run of the player, so it has a place of its own. */
  readonly opener: HTMLElement;
  private readonly list = el('ul');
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
    this.opener = el('div', 'open-run', button('button', RUN_TEXT.open, () => picker.click()), picker);
    this.root.append(el('h2', '', RUN_TEXT.title), this.list);
    this.root.hidden = true;
  }

  /** `hasCheckpoints` where runs with and without teleports are different things. `canSubmit` for those that have a place to go. */
  show({ pro, tp, last }: Runs, hasCheckpoints: boolean, canSubmit: (run: KeptRun) => boolean): void {
    const rows = [
      ...(pro === null ? [] : [this.row(hasCheckpoints ? RUN_TEXT.bestPro : RUN_TEXT.best, pro, canSubmit(pro))]),
      ...(tp === null ? [] : [this.row(RUN_TEXT.bestTp, tp, canSubmit(tp))]),
      ...(last === null || last === pro || last === tp ? [] : [this.row(RUN_TEXT.last, last, canSubmit(last))]),
    ];
    this.root.hidden = rows.length === 0;
    redraw(this.list, rows);
  }

  private row(name: string, run: KeptRun, canSubmit: boolean): HTMLElement {
    const { onSubmit, onWatch, onCopy, onSave } = this.handlers;
    return el(
      'li',
      'own-run',
      el('div', 'own-run-line', el('b', '', name), el('b', '', seconds(run.result.seconds))),
      el(
        'div',
        'buttons',
        ...(canSubmit ? [button('button', RUN_TEXT.submit, () => onSubmit(run))] : []),
        button('button', RUN_TEXT.watch, () => onWatch(run)),
        button('button', RUN_TEXT.copy, () => onCopy(run)),
        button('button', RUN_TEXT.save, () => onSave(run)),
      ),
    );
  }
}
