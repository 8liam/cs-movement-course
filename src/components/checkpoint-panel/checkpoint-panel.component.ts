import type { Sandbox } from '../../lib/sandbox/sandbox';
import { LiveFlag, LiveText, el } from '../../utils/dom';
import { whole } from '../../utils/format';
import { CHECKPOINT_TEXT, LIT } from './checkpoint-panel.config';

function row(text: { key: string; does: string }, ...children: Node[]): HTMLElement {
  return el('div', 'practice-row', el('kbd', 'key', text.key), el('span', '', text.does), ...children);
}

function light(node: HTMLElement): void {
  node.animate(LIT.frames, { ...LIT.options, pseudoElement: '::before' });
}

/** The keys of a room with checkpoints. The mouse is locked, so nothing here is clicked. */
export class CheckpointPanel {
  readonly root: HTMLElement;
  private readonly count = new LiveText('practice-count');
  private readonly checkpoint = row(CHECKPOINT_TEXT.checkpoint);
  private readonly teleport = row(CHECKPOINT_TEXT.teleport, this.count.node);
  private readonly unavailable = new LiveFlag(this.teleport, 'off');

  constructor() {
    this.root = el(
      'section',
      'plate practice',
      this.checkpoint,
      this.teleport,
      row(CHECKPOINT_TEXT.restart),
    );
  }

  lightCheckpoint(): void {
    light(this.checkpoint);
  }

  lightTeleport(): void {
    light(this.teleport);
  }

  update({ hasCheckpoint, run }: Sandbox): void {
    this.unavailable.set(!hasCheckpoint);
    this.count.set(run.teleports === 0 ? '' : whole(run.teleports));
  }
}
