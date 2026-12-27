import { CHECKPOINT_TEXT } from '../../components/checkpoint-panel/checkpoint-panel.config';
import { Hud } from '../../components/hud/hud.component';
import type { FrameStats } from '../../components/hud/hud.component';
import { stageReached } from '../../components/hud/hud.config';
import { el } from '../../utils/dom';
import { aimView, startView } from '../game/aim-view';
import { describeMovement, describeScore } from '../game/run-text';
import { CHECKPOINT_KEY, MENU_KEY, RESET_KEY, TELEPORT_KEY } from '../input/input.config';
import { KeyState } from '../input/key-state';
import { MouseLook } from '../input/mouse-look';
import { FixedLoop } from '../loop/fixed-loop';
import type { BuiltRoom } from '../map/map.types';
import { layMap } from '../map-file/lay-map';
import type { MapFile } from '../map-file/map-file.types';
import type { Stage } from '../render/stage';
import type { View } from '../render/stage.types';
import { LiveRun } from '../replay/live-run';
import type { ScoreEvent } from '../sandbox/sandbox.types';
import { loadSaved } from '../storage/storage';
import type { PersonalSettings } from '../storage/storage';
import type { Point } from '../geometry/geometry.types';
import { feetBelow } from './play-spot';
import { PLAY_KEY, PLAY_TEXT } from './playtest.config';

/** Where a player looks from who does not start at the spawn. */
export interface PlayFrom {
  readonly at: Point;
  readonly yaw: number;
  readonly pitch: number;
}

export interface PlaytestOptions {
  readonly stage: Stage;
  readonly canvas: HTMLCanvasElement;
  readonly parent: HTMLElement;
  readonly map: MapFile;
  readonly id: string;
  /** Null for the spawn. */
  readonly from: PlayFrom | null;
  readonly onEnd: () => void;
}

const NO_BEST = { any: undefined, pro: undefined } as const;

/**
 * The game in the middle of the editor: the same sandbox, input and HUD, in one map as it is right now.
 * Nothing of a run is kept. It is over when someone presses P or Esc, and is of no use after that.
 */
export class Playtest {
  private readonly options: PlaytestOptions;
  private readonly live: LiveRun;
  private readonly hud = new Hud();
  private readonly note = el('p', 'play-note', PLAY_TEXT.note);
  private readonly keys = new KeyState();
  private readonly mouse = new MouseLook();
  private readonly loop = new FixedLoop();
  private readonly view: View;
  private readonly personal: PersonalSettings = loadSaved().personal;
  private readonly listeners = new AbortController();
  private readonly stats: FrameStats = { drawCalls: 0, workMs: 0 };
  private lastFrame = performance.now();
  private request = 0;

  constructor(options: PlaytestOptions) {
    this.options = options;
    const { stage, parent, map, id, from } = options;
    const built = layMap(map, id);
    const feet = from === null ? null : feetBelow(built, from.at);
    const room: BuiltRoom = from === null || feet === null ? built : { ...built, spawn: { at: feet, yaw: from.yaw, pitch: from.pitch } };
    const course = { rooms: [room] };
    stage.setMap(course);
    this.live = new LiveRun({
      map: course,
      hands: this.personal,
      // Without a hash no run is kept: the map can be another one in a minute.
      hashOf: () => undefined,
      events: {
        onReset: () => this.hud.blink(),
        onStage: (number, seconds) => this.hud.announce(stageReached(number, seconds)),
        onScore: (event) => this.showScore(event),
        onUnkept: (event) => this.showScore(event),
        onCheckpoint: (worked) => {
          if (worked) this.hud.checkpoints.lightCheckpoint();
          else this.hud.announce(CHECKPOINT_TEXT.needsGround);
        },
        onTeleport: (worked) => {
          if (worked) this.hud.checkpoints.lightTeleport();
          else this.hud.announce(CHECKPOINT_TEXT.needsCheckpoint);
        },
      },
    });
    const { sandbox } = this.live;
    sandbox.settings.fov = this.personal.fov;
    this.view = startView(sandbox);
    this.hud.showRoom(room, NO_BEST);
    this.hud.showTuning(describeMovement(room.definition.settings));
    parent.append(this.hud.root, this.note);
    if (from !== null && feet === null) this.note.textContent = `${PLAY_TEXT.blocked} ${PLAY_TEXT.note}`;
    this.listen();
    this.takeMouse();
    this.fit();
    this.request = requestAnimationFrame((now) => this.frame(now));
  }

  /** For tests in a browser, and for whoever wants to know how it goes. */
  get sandbox(): LiveRun['sandbox'] {
    return this.live.sandbox;
  }

  end(): void {
    if (this.listeners.signal.aborted) return;
    const { canvas, stage, onEnd } = this.options;
    this.listeners.abort();
    cancelAnimationFrame(this.request);
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    this.hud.root.remove();
    this.note.remove();
    stage.setMap({ rooms: [] });
    onEnd();
  }

  private listen(): void {
    const { signal } = this.listeners;
    const { canvas } = this.options;
    let wasLocked = false;
    document.addEventListener('pointerlockchange', () => {
      this.mouse.restart();
      const isLocked = document.pointerLockElement === canvas;
      // Esc under pointer lock only shows up as this.
      if (wasLocked && !isLocked) this.end();
      wasLocked = isLocked;
      if (isLocked) this.note.textContent = PLAY_TEXT.note;
    }, { signal });
    document.addEventListener('mousemove', ({ movementX, movementY }) => {
      if (document.pointerLockElement === canvas) this.mouse.move(this.live, movementX, movementY);
    }, { signal });
    window.addEventListener('mousedown', () => this.takeMouse(), { signal });
    window.addEventListener('contextmenu', (event) => event.preventDefault(), { signal });
    window.addEventListener('wheel', (event) => {
      event.preventDefault();
      if (event.deltaY !== 0) this.keys.scroll();
    }, { passive: false, signal });
    // Before the editor hears of them: in here they are keys of the game.
    window.addEventListener('keydown', (event) => this.onKeyDown(event), { capture: true, signal });
    window.addEventListener('keyup', (event) => this.keys.release(event.code), { signal });
    window.addEventListener('resize', () => this.fit(), { signal });
    window.addEventListener('blur', () => this.end(), { signal });
    // Ctrl ducks, and Ctrl+W closes the page. This asks before.
    window.addEventListener('beforeunload', (event) => {
      if (this.sandbox.player.input.duck) event.preventDefault();
    }, { signal });
  }

  private onKeyDown(event: KeyboardEvent): void {
    const { code, repeat } = event;
    event.stopImmediatePropagation();
    if ((code === PLAY_KEY || code === MENU_KEY) && !repeat) {
      event.preventDefault();
      this.end();
      return;
    }
    if (code === RESET_KEY && !event.ctrlKey && !event.metaKey) {
      if (!repeat) this.sandbox.reset('player');
    } else if (code === CHECKPOINT_KEY && !repeat) this.live.setCheckpoint();
    else if (code === TELEPORT_KEY && !repeat) this.live.teleport();
    else if (this.keys.press(code)) event.preventDefault();
  }

  /** A browser refuses for a second after Esc. Then a click does it. */
  private takeMouse(): void {
    const { canvas } = this.options;
    if (document.pointerLockElement === canvas) return;
    const refused = (): void => {
      if (!this.listeners.signal.aborted) this.note.textContent = `${PLAY_TEXT.click} ${PLAY_TEXT.note}`;
    };
    // Raw counts of the mouse where the browser has them, as in the game.
    const plain = (): Promise<void> => Promise.resolve(canvas.requestPointerLock());
    void Promise.resolve(canvas.requestPointerLock({ unadjustedMovement: true })).catch((error: unknown) => {
      if (error instanceof DOMException && error.name === 'NotSupportedError') return plain().catch(refused);
      refused();
      return undefined;
    });
  }

  private showScore(event: ScoreEvent): void {
    this.hud.announce(describeScore(event, this.sandbox.room.definition).join('  '));
  }

  private fit(): void {
    this.options.stage.resize(innerWidth, innerHeight, devicePixelRatio);
  }

  private frame(now: number): void {
    const start = performance.now();
    const seconds = Math.max(0, now - this.lastFrame) / 1000;
    this.lastFrame = now;
    const { stage } = this.options;
    const alpha = this.loop.advance(seconds, this.personal.tickRate, () => {
      this.keys.apply(this.sandbox.player);
      this.live.tick();
    });
    aimView(this.view, this.sandbox, alpha);
    stage.render(this.view, now / 1000);
    this.stats.drawCalls = stage.drawCalls;
    this.stats.workMs = performance.now() - start;
    this.hud.update(this.sandbox, seconds, this.stats);
    this.request = requestAnimationFrame((next) => this.frame(next));
  }
}
