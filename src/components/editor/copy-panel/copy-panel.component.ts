import { COPY_FIELDS, COPY_TEXT } from '../../../lib/editor/copy-plan.config';
import { copyDesk, planProblem } from '../../../lib/editor/copy-plan';
import type { CopyDesk, CopyPlan } from '../../../lib/editor/copy-plan';
import type { FieldValue } from '../../../lib/editor/fields.types';
import type { MapEditor } from '../../../lib/editor/map-editor';
import { button, el } from '../../../utils/dom';
import { Form } from '../field/form.component';
import { COPY_PANEL_TEXT } from './copy-panel.config';

export interface CopyPanelOptions {
  readonly editor: MapEditor;
  readonly say: (message: string) => void;
  readonly onNote: (note: string | null) => void;
  /** The plan changed, so the picture is another one. */
  readonly onPlan: () => void;
}

function withField(plan: CopyPlan, path: string, value: FieldValue): CopyPlan {
  const [key, axis = ''] = path.split('.');
  if (key === 'isRound') return { ...plan, isRound: value === true };
  const number = typeof value === 'number' ? value : 0;
  if (key === 'count') return { ...plan, count: number };
  if (key === 'turn') return { ...plan, turn: number };
  const [x, y, z] = plan.by;
  return { ...plan, by: [axis === '0' ? number : x, axis === '1' ? number : y, axis === '2' ? number : z] };
}

function readPlan({ count, by, turn, isRound }: CopyPlan, path: string): FieldValue {
  const [key, axis] = path.split('.');
  if (key === 'by') return by[Number(axis)];
  return key === 'count' ? count : key === 'turn' ? turn : isRound;
}

/** The numbers of a row of copies. The picture shows them before they are in the map. */
export class CopyPanel {
  readonly root: HTMLElement;
  private readonly desk: CopyDesk;
  private readonly form: Form;
  private readonly apply: HTMLButtonElement;

  constructor({ editor, say, onNote, onPlan }: CopyPanelOptions) {
    const desk = copyDesk(editor);
    this.desk = desk;
    this.form = new Form({ onChange: (path, value) => this.change(path, value), stepOf: () => editor.grid, onNote });
    this.apply = button('ed-button ed-play', '', () => {
      const result = desk.apply();
      if (!result.ok) say(result.message);
    });
    this.root = el('section', 'ed-panel', el('h2', '', COPY_PANEL_TEXT.title), this.form.root, el('div', 'ed-actions', this.apply, button('ed-button', COPY_PANEL_TEXT.cancel, () => desk.set(null))));
    this.root.ariaLabel = COPY_PANEL_TEXT.title;
    desk.subscribe(() => {
      this.show();
      onPlan();
    });
  }

  show(): void {
    const { plan, items } = this.desk;
    this.root.hidden = plan === null || items === null;
    // Whoever selects nothing is done with it.
    if (plan !== null && items === null) this.desk.set(null);
    if (plan === null || items === null) return;
    this.apply.textContent = COPY_TEXT.step(plan.count);
    this.form.show(COPY_FIELDS, (path) => readPlan(plan, path));
  }

  private change(path: string, value: FieldValue): string | null {
    const { plan } = this.desk;
    if (plan === null) return null;
    const next = withField(plan, path, value);
    // A step of nothing is fine while the others are still to be typed.
    const problem = path === 'count' ? planProblem({ ...next, turn: 1 }) : null;
    if (problem === null) this.desk.set(next);
    return problem;
  }
}
