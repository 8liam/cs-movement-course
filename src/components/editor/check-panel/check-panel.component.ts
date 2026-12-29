import type { Stuck } from '../../../check/check.types';
import type { PersonCheck } from '../../../lib/editor/person-check';
import type { FinishedRun } from '../../../lib/editor/person-check.types';
import { LiveText, button, el } from '../../../utils/dom';
import { Flyout } from '../flyout/flyout.component';
import { describeCheck } from './check-card';
import { minutes } from '../../../utils/format';
import { CHECK_TEXT, CLOCK_STEP } from './check-panel.config';
import type { CheckAction, CheckBlock, CheckCard, HardnessLine } from './check-panel.types';

const NOWHERE: readonly Stuck[] = [];

/** Who played a run that is watched. */
export type RunBy = 'player' | 'bot';

export interface CheckPanelHandlers {
  readonly onPlay: () => void;
  /** Resolves when it is over and the editor is back. */
  readonly onWatch: (run: FinishedRun, by: RunBy) => Promise<void>;
  readonly onLook: (stuck: Stuck) => void;
  /** There is something else to mark in the picture. */
  readonly onStuck: (stuck: readonly Stuck[]) => void;
  readonly say: (message: string) => void;
}

/** Whether a person can do the map, who has shown it, and how hard it is. */
export class CheckPanel {
  readonly root: HTMLElement;
  private readonly check: PersonCheck;
  private readonly handlers: CheckPanelHandlers;
  private readonly flyout = new Flyout({ name: CHECK_TEXT.question, stays: true, onOpen: () => void this.check.refresh() });
  private readonly short = el('span', 'ed-check-short');
  private readonly progress = new LiveText('ed-check-progress');
  private readonly clock = new LiveText('ed-check-clock');
  private ticking: ReturnType<typeof setInterval> | undefined;
  private readonly stop: () => void;
  private wasWorking = false;
  private shown = '';

  constructor(check: PersonCheck, handlers: CheckPanelHandlers) {
    this.check = check;
    this.handlers = handlers;
    this.root = this.flyout.root;
    this.root.classList.add('ed-check-panel');
    this.flyout.button.replaceChildren(el('span', 'ed-check-question', CHECK_TEXT.question), this.short);
    this.stop = check.subscribe(() => this.show());
    this.show();
  }

  dispose(): void {
    this.stop();
    clearInterval(this.ticking);
    this.flyout.dispose();
  }

  /** For the key: opens the box with the keyboard in it. */
  open(): void {
    if (this.root.hidden) {
      this.handlers.say(CHECK_TEXT.playFirst);
      return;
    }
    this.flyout.show(true);
    this.focusBox();
  }

  private show(): void {
    const { view } = this.check;
    const { player, bot, open, work } = view;
    const card = describeCheck(view);
    this.root.hidden = card === null;
    this.handlers.onStuck(player === null && bot === null && open !== null ? open.stuck : NOWHERE);
    if (card === null) {
      this.flyout.show(false);
      return;
    }
    this.short.textContent = card.short;
    this.flyout.button.dataset['tone'] = card.tone;
    this.flyout.button.ariaLabel = `${CHECK_TEXT.question}: ${card.short}`;
    this.progress.set(card.progress ?? '');
    this.draw(card);
    // Whoever closed the box to go on building still hears of it.
    if (this.wasWorking && work === null && !this.flyout.isOpen) this.handlers.say(CHECK_TEXT.done(card.short));
    this.wasWorking = work !== null;
    this.showClock();
    if (work === null) {
      clearInterval(this.ticking);
      this.ticking = undefined;
    } else this.ticking ??= setInterval(() => this.showClock(), CLOCK_STEP);
  }

  private showClock(): void {
    const { work } = this.check.view;
    if (work !== null) this.clock.set(CHECK_TEXT.since(minutes((Date.now() - work.begun) / 1000)));
  }

  /** Only built again when it says something else, so that a button keeps the keyboard while a check goes on. */
  private draw({ blocks, problem, progress }: CheckCard): void {
    const wanted = JSON.stringify([blocks, problem, progress !== null]);
    if (wanted === this.shown) return;
    this.shown = wanted;
    const { box } = this.flyout;
    const { activeElement } = document;
    const isInside = activeElement !== null && box.contains(activeElement);
    const kept = isInside && activeElement instanceof HTMLElement ? activeElement.dataset['keep'] : undefined;
    const nodes = blocks.map((block, index) => this.block(block, index === 0 && progress !== null));
    const trouble = el('p', 'ed-problem', problem ?? '');
    trouble.role = 'alert';
    box.replaceChildren(...nodes, ...(problem === null ? [] : [trouble]));
    if (isInside) this.focusBox(kept);
  }

  private focusBox(keep?: string): void {
    const buttons = [...this.flyout.box.querySelectorAll('button')];
    (buttons.find(({ dataset }) => dataset['keep'] === keep) ?? buttons[0] ?? this.flyout.button).focus();
  }

  private block({ title, lines, stages, buttons }: CheckBlock, hasProgress: boolean): HTMLElement {
    const actions = buttons.map(({ action, name, isMain = false }) => {
      const node = button(isMain ? 'ed-button ed-play' : 'ed-button', name, () => void this.do(action));
      node.dataset['keep'] = action.kind === 'look' ? `look ${action.at}` : action.kind;
      return node;
    });
    return el(
      'section', 'ed-check-block',
      ...(title === null ? [] : [el('h2', '', title)]),
      ...(hasProgress ? [this.progress.node, this.clock.node] : []),
      ...(stages.length === 0 ? [] : [el('ul', 'ed-hardness', ...stages.map((stage) => this.stage(stage)))]),
      ...lines.map((line) => el('p', '', line)),
      ...(actions.length === 0 ? [] : [el('div', 'ed-actions', ...actions)]),
    );
  }

  private stage({ stage, label, measured }: HardnessLine): HTMLElement {
    return el('li', '', el('div', 'ed-hardness-line', el('span', 'ed-name', stage), el('b', '', label)), el('small', '', measured));
  }

  private async do(action: CheckAction): Promise<void> {
    const { check, handlers } = this;
    switch (action.kind) {
      case 'search':
      case 'measure':
        return check[action.kind]();
      case 'stop':
        return check.stop();
      case 'play':
        return handlers.onPlay();
      case 'look': {
        const stuck = check.view.open?.stuck[action.at];
        // The box would lie on what there is to see.
        this.flyout.show(false);
        this.flyout.button.focus();
        if (stuck !== undefined) handlers.onLook(stuck);
        return undefined;
      }
      default:
        return this.watch(action.kind === 'watch-bot' ? 'bot' : 'player', action.kind);
    }
  }

  private async watch(by: RunBy, keep: string): Promise<void> {
    await this.check.refresh();
    const run = this.check.view[by];
    if (run === null) return;
    await this.handlers.onWatch(run, by);
    if (this.flyout.isOpen) this.focusBox(keep);
  }
}
