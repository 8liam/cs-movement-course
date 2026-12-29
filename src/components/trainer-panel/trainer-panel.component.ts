import { hintFor } from '../../lib/trainer/jump-hint';
import { syncOf } from '../../lib/trainer/strafe-trainer';
import type { StrafeTrainer } from '../../lib/trainer/strafe-trainer';
import type { JumpStrafes } from '../../lib/trainer/strafe-trainer.types';
import { LiveText, el } from '../../utils/dom';
import { whole } from '../../utils/format';
import { HINTS, HINT_SECONDS, TRAINER_TEXT } from './trainer-panel.config';

const PERCENT = 100;

/** The sync of the last jump, and after a bad one what to do better. */
export class TrainerPanel {
  readonly root: HTMLElement;
  private readonly hint = new LiveText('trainer-hint');
  private readonly sync = new LiveText('trainer-sync');
  private shown: JumpStrafes | null = null;
  /** What to say about the jump that is shown. */
  private advice = '';
  private age = 0;

  constructor() {
    this.root = el('section', 'plate trainer', this.hint.node, this.sync.node);
    this.root.hidden = true;
    this.showJump(null, 1);
  }

  turn(isOn: boolean): void {
    this.root.hidden = !isOn;
  }

  /** Call once a frame. */
  update({ landed }: StrafeTrainer, tickRate: number, frameSeconds: number): void {
    if (this.root.hidden) return;
    if (landed !== this.shown) this.showJump(landed, tickRate);
    this.age += frameSeconds;
    this.hint.set(this.age > HINT_SECONDS ? '' : this.advice);
  }

  private showJump(jump: JumpStrafes | null, tickRate: number): void {
    this.shown = jump;
    this.age = 0;
    const mistake = jump === null ? null : hintFor(jump, tickRate);
    this.advice = mistake === null ? '' : HINTS[mistake];
    this.sync.set(jump === null ? TRAINER_TEXT.waiting : TRAINER_TEXT.sync(whole(syncOf(jump) * PERCENT)));
  }
}
