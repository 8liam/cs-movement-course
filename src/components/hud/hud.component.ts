import type { Split, StageTable as Table } from '../../lib/game/stage-compare.types';
import type { BuiltRoom } from '../../lib/map/map.types';
import type { Sandbox } from '../../lib/sandbox/sandbox';
import type { RunPhase } from '../../lib/sandbox/sandbox.types';
import type { RoomBest } from '../../lib/storage/storage';
import { LiveFlag, LiveText, el } from '../../utils/dom';
import { score, seconds, signed, whole } from '../../utils/format';
import { CheckpointPanel } from '../checkpoint-panel/checkpoint-panel.component';
import { FinishCard } from '../finish-card/finish-card.component';
import type { Finish } from '../finish-card/finish-card.types';
import { StageTable } from '../stage-table/stage-table.component';
import { compare } from '../stage-table/stage-table.config';
import { TrainerPanel } from '../trainer-panel/trainer-panel.component';
import { AGAINST, BEST_NAMES, CLOCK_INTERVAL, KEY_CAPS, RESPAWN_HINT, STATS_INTERVAL, TOAST_MS, WATCH_HINT, comparedWith } from './hud.config';
import { SpeedGraph } from './speed-graph';

export interface FrameStats {
  drawCalls: number;
  /** Script time of the last frame, in milliseconds. */
  workMs: number;
}

/** Everything drawn over the 3D view while playing. Reads the sandbox, changes nothing in it. */
export class Hud {
  readonly root: HTMLElement;
  readonly checkpoints = new CheckpointPanel();
  readonly trainer = new TrainerPanel();
  private readonly stages = new StageTable();
  private readonly finishCard = new FinishCard();
  private readonly title = new LiveText('card-title');
  private readonly goal = new LiveText('card-goal');
  private readonly hint = new LiveText('card-hint');
  private readonly clock = new LiveText('clock-time');
  private readonly best = new LiveText('clock-best');
  private readonly watchHint = el('span', 'clock-watch', WATCH_HINT);
  private readonly respawnHint = el('span', 'clock-respawn', RESPAWN_HINT);
  private readonly watching = el('section', 'plate watching');
  private readonly clockBox: HTMLElement;
  private readonly speed = new LiveText('speed');
  private readonly takeoff = new LiveText('takeoff');
  private readonly jump = new LiveText('jump');
  private readonly tuning = new LiveText('tuning');
  private readonly stats = new LiveText('stats');
  private readonly toast = el('div', 'toast');
  private readonly flash = el('div', 'flash');
  private readonly graph = new SpeedGraph();
  private readonly keys = KEY_CAPS.map(({ action, cap }) => ({
    action,
    flag: new LiveFlag(el('kbd', `key key-${action}`, cap), 'on'),
  }));
  private readonly states = {
    ground: this.state('GROUND'),
    air: this.state('AIR'),
    surf: this.state('SURF'),
    ladder: this.state('LADDER'),
    duck: this.state('DUCKED'),
    water: this.state('WATER'),
  };
  private readonly waterLevel = new LiveText('water-level');
  private readonly running: LiveFlag;
  private phase: RunPhase = 'idle';
  private clockDue = 0;
  private statsDue = 0;
  private frames = 0;
  private work = 0;
  private lastTakeoffs = 0;
  private lastTakeoffSpeed = 0;
  private lastLandings = 0;
  private toastTimer = 0;

  constructor() {
    this.states.water.node.append(' ', this.waterLevel.node);
    this.clockBox = el('section', 'plate clock', this.clock.node, this.respawnHint, this.best.node, this.watchHint);
    this.root = el(
      'div',
      'hud',
      this.flash,
      el('div', 'crosshair'),
      el(
        'section',
        'plate card',
        el('h2', '', this.title.node),
        this.goal.node,
        this.hint.node,
      ),
      el('div', 'corner', this.clockBox, this.stages.root),
      this.watching,
      this.checkpoints.root,
      this.toast,
      this.finishCard.root,
      el(
        'div',
        'dash',
        el(
          'section',
          'plate deck',
          el('div', 'keys', ...this.keys.map(({ flag }) => flag.node)),
          el(
            'div',
            'gauge',
            this.speed.node,
            this.graph.node,
            el('div', 'jump-line', this.takeoff.node, this.jump.node),
          ),
          el('div', 'states', ...Object.values(this.states).map(({ node }) => node)),
        ),
        this.trainer.root,
      ),
      this.tuning.node,
      this.stats.node,
    );
    this.running = new LiveFlag(this.root, 'is-running');
    this.showWatching([]);
    this.showWatchHint(false);
    this.takeoff.set('TAKEOFF 0');
    this.jump.set('JUMP 0');
  }

  showRoom({ definition }: BuiltRoom, best: RoomBest): void {
    this.title.set(definition.title);
    this.goal.set(definition.goal ?? '');
    this.hint.set(definition.hint ?? '');
    this.checkpoints.root.hidden = definition.checkpoints !== true;
    this.clockBox.hidden = definition.score === 'none';
    this.showBest(definition, best);
    this.phase = 'idle';
    this.clock.set(definition.score === 'distance' ? '0.0' : '0.00');
  }

  showBest(
    { score: kind, checkpoints }: BuiltRoom['definition'],
    { pro, tp }: RoomBest,
  ): void {
    const line = (name: string, value: number | undefined): string =>
      `${name} ${value === undefined ? 'none yet' : score(value, kind)}`;
    this.best.set(checkpoints === true ? `${line(BEST_NAMES.pro, pro)}\n${line(BEST_NAMES.tp, tp)}` : line(BEST_NAMES.all, pro));
  }

  /** There is a best run that a key shows. */
  showWatchHint(isThere: boolean): void {
    this.watchHint.hidden = !isThere;
  }

  /** What is being watched and what that means. No lines: someone plays. */
  showWatching([title, ...lines]: readonly string[]): void {
    this.watching.hidden = title === undefined;
    this.watching.replaceChildren(el('b', '', title ?? ''), ...lines.map((line) => el('p', '', line)));
  }

  showTuning(text: string): void {
    this.tuning.set(text);
  }

  /** `text` is what happened, with the time in it. After it stands how far ahead or behind that is. */
  announceSplit(text: string, { ticks, than, tickRate, against }: Split, hasCheckpoints: boolean): void {
    if (than === null || against === null) {
      this.announce(text);
      return;
    }
    const gap = compare(ticks, than, tickRate);
    this.announce(text, el('span', gap.state, gap.text), el('small', '', AGAINST + comparedWith(against, hasCheckpoints)));
  }

  /** The parts of a finished run, or null for none. */
  showStages(table: Table | null, hasCheckpoints: boolean): void {
    if (table === null && this.stages.root.hidden) return;
    const name = table === null || table.against === null ? null : comparedWith(table.against, hasCheckpoints);
    this.stages.show(table, name);
  }

  announce(text: string, ...more: Node[]): void {
    this.toast.replaceChildren(text, ...more);
    this.toast.classList.add('on');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toast.classList.remove('on'), TOAST_MS);
  }

  /** A best run and what to do with it, or null for none. Stands where short messages are, so those go. */
  showFinish(finish: Finish | null): void {
    this.finishCard.show(finish);
    if (finish !== null) this.toast.classList.remove('on');
  }

  /** A blink of mist that covers a teleport. */
  blink(): void {
    this.graph.clear();
    this.flash.getAnimations().forEach((animation) => animation.cancel());
    this.flash.animate([{ opacity: 0.9 }, { opacity: 0 }], { duration: 220, easing: 'ease-out' });
  }

  update(sandbox: Sandbox, frameSeconds: number, stats: FrameStats): void {
    const { player, run, jumps } = sandbox;
    this.speed.set(whole(player.horizontalSpeed));
    this.graph.add(player.horizontalSpeed, jumps.state.takeoffs, frameSeconds);
    for (const { action, flag } of this.keys) flag.set(player.input[action]);

    const { ground, air, surf, ladder, water, duck } = this.states;
    const isSwimming = player.waterLevel >= 2;
    ground.set(player.onGround);
    surf.set(player.surfing);
    ladder.set(player.onLadder);
    duck.set(player.ducked);
    water.set(player.waterLevel > 0);
    air.set(!player.onGround && !player.surfing && !player.onLadder && !isSwimming);
    this.waterLevel.set(whole(player.waterLevel));

    this.running.set(run.phase === 'running');
    const { needsRespawn } = sandbox;
    if (this.respawnHint.hidden === needsRespawn) this.respawnHint.hidden = !needsRespawn;
    this.checkpoints.update(sandbox);
    this.updateJump(sandbox);
    this.updateClock(sandbox, frameSeconds);
    this.updateStats(frameSeconds, stats);
  }

  private state(name: string): LiveFlag {
    return new LiveFlag(el('span', 'state', name), 'on');
  }

  private updateJump({ jumps, room }: Sandbox): void {
    const { takeoffs, takeoffSpeed, landings, distance } = jumps.state;
    if (takeoffs !== this.lastTakeoffs) {
      const change = signed(takeoffSpeed - this.lastTakeoffSpeed);
      this.takeoff.set(`TAKEOFF ${whole(takeoffSpeed)} ${change}`);
      this.lastTakeoffs = takeoffs;
      this.lastTakeoffSpeed = takeoffSpeed;
    }
    if (landings === this.lastLandings) return;
    this.lastLandings = landings;
    this.jump.set(`JUMP ${distance.toFixed(1)}`);
    if (room.definition.score === 'distance') this.clock.set(distance.toFixed(1));
  }

  private updateClock(sandbox: Sandbox, frameSeconds: number): void {
    const { run, room } = sandbox;
    if (room.definition.score !== 'time') return;
    this.clockDue += frameSeconds;
    const changed = run.phase !== this.phase;
    if (!changed && (run.phase !== 'running' || this.clockDue < CLOCK_INTERVAL)) return;
    this.phase = run.phase;
    this.clockDue = 0;
    this.clock.set(seconds(sandbox.seconds));
  }

  private updateStats(frameSeconds: number, { drawCalls, workMs }: FrameStats): void {
    this.frames++;
    this.work += workMs;
    this.statsDue += frameSeconds;
    if (this.statsDue < STATS_INTERVAL) return;
    const fps = Math.round(this.frames / this.statsDue);
    this.stats.set(
      `${fps} fps   ${(this.work / this.frames).toFixed(1)} ms   ${drawCalls} draws`,
    );
    this.frames = 0;
    this.work = 0;
    this.statsDue = 0;
  }
}
