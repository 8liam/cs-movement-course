import { Hud } from '../../components/hud/hud.component';
import type { FrameStats } from '../../components/hud/hud.component';
import { stageReached } from '../../components/hud/hud.config';
import { score } from '../../utils/format';
import { startView } from '../game/aim-view';
import type { KeptRun } from '../game/run-shelf';
import { describeMovement } from '../game/run-text';
import { Watch } from '../game/watch';
import { MENU_KEY, RESET_KEY } from '../input/input.config';
import type { BuiltRoom } from '../map/map.types';
import type { Stage } from '../render/stage';
import type { View } from '../render/stage.types';
import type { Sandbox } from '../sandbox/sandbox';
import { loadSaved } from '../storage/storage';
import { NO_BEST, PLAY_KEY } from './playtest.config';
import { WATCH_REST, WATCH_TEXT } from './run-watch.config';

export interface RunWatchOptions {
  readonly stage: Stage;
  readonly parent: HTMLElement;
  readonly room: BuiltRoom;
  readonly run: KeptRun;
  readonly by: 'player' | 'bot';
  readonly onEnd: () => void;
}

/**
 * A run in the middle of the editor, through the eyes of whoever played it. It is over a moment after the
 * finish, or when someone presses P or Esc, and is of no use after that.
 */
export class RunWatch {
  private readonly options: RunWatchOptions;
  private readonly watch: Watch;
  private readonly hud = new Hud();
  private readonly view: View;
  private readonly fov = loadSaved().personal.fov;
  private readonly stats: FrameStats = { drawCalls: 0, workMs: 0 };
  private readonly listeners = new AbortController();
  private lastFrame = performance.now();
  private request = 0;
  private rest: ReturnType<typeof setTimeout> | undefined;

  constructor(options: RunWatchOptions) {
    this.options = options;
    const { stage, parent, room, run, by } = options;
    const { definition } = room;
    const { seconds } = run.result;
    stage.setMap({ rooms: [room] });
    this.watch = new Watch(room, run, {
      onReset: () => this.hud.blink(),
      onStage: (number, time) => this.hud.announce(stageReached(number, time)),
      onEnd: () => {
        this.hud.announce(score(seconds, 'time'));
        this.rest = setTimeout(() => this.end(), WATCH_REST);
      },
    });
    this.view = startView(this.watch.sandbox);
    this.hud.showRoom(room, NO_BEST);
    this.hud.showTuning(describeMovement(definition.settings));
    this.hud.showWatching([...WATCH_TEXT[by](seconds), WATCH_TEXT.keys]);
    parent.append(this.hud.root);
    const { signal } = this.listeners;
    // Before the editor hears of them.
    window.addEventListener('keydown', (event) => this.onKey(event), { capture: true, signal });
    window.addEventListener('contextmenu', (event) => event.preventDefault(), { signal });
    window.addEventListener('resize', () => this.fit(), { signal });
    this.fit();
    this.request = requestAnimationFrame((now) => this.frame(now));
  }

  get sandbox(): Sandbox {
    return this.watch.sandbox;
  }

  end(): void {
    if (this.listeners.signal.aborted) return;
    this.listeners.abort();
    clearTimeout(this.rest);
    cancelAnimationFrame(this.request);
    this.hud.root.remove();
    this.options.stage.setMap({ rooms: [] });
    this.options.onEnd();
  }

  private onKey(event: KeyboardEvent): void {
    const { code, repeat, ctrlKey, metaKey } = event;
    event.stopImmediatePropagation();
    if (repeat || ctrlKey || metaKey) return;
    if (code === PLAY_KEY || code === MENU_KEY) {
      event.preventDefault();
      this.end();
    } else if (code === RESET_KEY) {
      clearTimeout(this.rest);
      this.watch.restart();
    }
  }

  private fit(): void {
    this.options.stage.resize(innerWidth, innerHeight, devicePixelRatio);
  }

  private frame(now: number): void {
    const start = performance.now();
    const elapsed = Math.max(0, now - this.lastFrame) / 1000;
    this.lastFrame = now;
    const { stage } = this.options;
    this.watch.draw(this.view, elapsed, this.fov);
    stage.render(this.view, now / 1000);
    this.stats.drawCalls = stage.drawCalls;
    this.stats.workMs = performance.now() - start;
    this.hud.update(this.sandbox, elapsed, this.stats);
    this.request = requestAnimationFrame((next) => this.frame(next));
  }
}
