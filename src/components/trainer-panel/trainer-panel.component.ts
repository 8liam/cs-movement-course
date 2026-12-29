import { hintFor } from '../../lib/trainer/jump-hint';
import { shareOf, syncOf } from '../../lib/trainer/strafe-trainer';
import type { StrafeTrainer } from '../../lib/trainer/strafe-trainer';
import type { JumpStrafes } from '../../lib/trainer/strafe-trainer.types';
import { LiveFlag, LiveText, el } from '../../utils/dom';
import { whole } from '../../utils/format';
import { HINTS, HINT_SECONDS, TRAINER_TEXT, UNMEASURED } from './trainer-panel.config';
import { StrafeBars } from './strafe-bars';

const PERCENT = 100;

/**
 * The strafes of the jump that goes on as bars, and the numbers of the last one that landed. With one hop after the
 * other there is no time on the ground to read them.
 */
export class TrainerPanel {
  readonly root: HTMLElement;
  private readonly bars = new StrafeBars();
  private readonly strafes = new LiveText('');
  private readonly sync = new LiveText('');
  private readonly gain = new LiveText('');
  private readonly speeds = new LiveText('');
  private readonly change = new LiveText('');
  private readonly hint = new LiveText('trainer-hint');
  private readonly empty: LiveFlag;
  private shown: JumpStrafes | null = null;
  /** What to say about the jump that is shown. */
  private advice: string = TRAINER_TEXT.waiting;
  private age = 0;

  constructor() {
    this.root = el(
      'section',
      'plate trainer',
      this.bars.node,
      el('p', 'trainer-line', this.strafes.node, this.sync.node, this.gain.node),
      el('p', 'trainer-line', this.speeds.node, this.change.node),
      this.hint.node,
    );
    this.empty = new LiveFlag(this.root, 'is-empty');
    this.root.hidden = true;
    this.showJump(null, 1);
  }

  turn(isOn: boolean): void {
    this.root.hidden = !isOn;
  }

  /** Call once a frame. */
  update({ jump, landed, unmeasured }: StrafeTrainer, tickRate: number, frameSeconds: number): void {
    if (this.root.hidden) return;
    this.empty.set(landed === null && jump === null);
    this.bars.update((unmeasured === null ? jump : null)?.strafes ?? [], frameSeconds);
    if (landed !== this.shown) this.showJump(landed, tickRate);
    this.age += frameSeconds;
    if (landed !== null && this.age > HINT_SECONDS) this.advice = '';
    this.hint.set(unmeasured === null ? this.advice : UNMEASURED[unmeasured]);
  }

  private showJump(jump: JumpStrafes | null, tickRate: number): void {
    this.shown = jump;
    this.age = 0;
    const mistake = jump === null ? null : hintFor(jump, tickRate);
    this.advice = jump === null ? TRAINER_TEXT.waiting : mistake === null ? '' : HINTS[mistake];
    if (jump === null) {
      for (const text of [this.strafes, this.sync, this.gain, this.speeds, this.change]) text.set('');
      return;
    }
    const { strafes, isHop, pre, takeoff, gained, lost } = jump;
    this.strafes.set(TRAINER_TEXT.strafes(strafes.length));
    this.sync.set(`${whole(syncOf(jump) * PERCENT)}% ${TRAINER_TEXT.sync}`);
    this.gain.set(`${whole(shareOf(jump) * PERCENT)}% ${TRAINER_TEXT.gain}`);
    this.speeds.set(isHop ? TRAINER_TEXT.hop(whole(pre), whole(takeoff)) : TRAINER_TEXT.jump(whole(takeoff)));
    this.change.set(`+${whole(gained)}  -${whole(lost)}`);
  }
}
