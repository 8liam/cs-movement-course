import { CHECKPOINT_TEXT } from '../../components/checkpoint-panel/checkpoint-panel.config';
import { Hud } from '../../components/hud/hud.component';
import type { FrameStats } from '../../components/hud/hud.component';
import { MENU_TEXT } from '../../components/menu/menu.config';
import { Menu } from '../../components/menu/menu.component';
import { SettingsPanel } from '../../components/settings-panel/settings-panel.component';
import { count, score } from '../../utils/format';
import { HUB_KEY } from '../hub/hub.config';
import { KeyState } from '../input/key-state';
import { MouseLook } from '../input/mouse-look';
import { ShortcutGuard, browserPage } from '../input/shortcut-guard';
import {
  CHECKPOINT_KEY,
  COMMAND_KEYS,
  MENU_KEY,
  RESET_KEY,
  TELEPORT_KEY,
} from '../input/input.config';
import { FixedLoop } from '../loop/fixed-loop';
import type { BuiltRoom, SandboxMap } from '../map/map.types';
import { Stage } from '../render/stage';
import type { View } from '../render/stage.types';
import type { MovementSettings, RoomId } from '../room/room.types';
import { Sandbox } from '../sandbox/sandbox';
import type { SandboxEvents } from '../sandbox/sandbox.types';
import { bestOfAll, loadSaved, storeSaved } from '../storage/storage';
import type { PersonalSettings } from '../storage/storage';
import { aimView, startView } from './aim-view';
import { RoomPreviews } from './room-previews';

type Mode = 'menu' | 'playing';
/** busy: asked too soon after Esc, so a second click works. refused: it never will here. */
type LockResult = 'locked' | 'busy' | 'refused';
type ScoreEvent = Parameters<NonNullable<SandboxEvents['onScore']>>[0];

const LOCK_MESSAGES = {
  busy: MENU_TEXT.lockBusy,
  refused: MENU_TEXT.lockRefused,
} as const satisfies Record<Exclude<LockResult, 'locked'>, string>;

function errorName(error: unknown): string {
  return error instanceof DOMException ? error.name : '';
}

function lockFailure(error: unknown): 'busy' | 'refused' {
  return errorName(error) === 'WrongDocumentError' ? 'refused' : 'busy';
}

function describeMovement(movement: MovementSettings): string {
  return [
    `air accelerate ${movement.airAccelerate}`,
    `auto bhop ${movement.autobhop ? 'on' : 'off'}`,
    `takeoff clamp ${movement.bhopSpeedClamp ? '286' : movement.prestrafe === 'kzt' ? '380' : 'off'}`,
    `prestrafe ${movement.prestrafe}`,
    `stamina ${movement.stamina ? 'on' : 'off'}`,
  ].join('\n');
}

/** Ties the headless sandbox to the page: frames, mouse, keys, menu and HUD. */
export class Game {
  private readonly canvas: HTMLCanvasElement;
  private readonly map: SandboxMap;
  private readonly sandbox: Sandbox;
  private readonly stage: Stage;
  private readonly hud = new Hud();
  private readonly menu: Menu;
  private readonly panel: SettingsPanel;
  private readonly keys = new KeyState();
  private readonly mouse = new MouseLook();
  private readonly guard = new ShortcutGuard(browserPage());
  private readonly loop = new FixedLoop();
  private readonly previews: RoomPreviews;
  private readonly saved = loadSaved();
  private readonly view: View;
  /** Ends every listener on the page. */
  private readonly listeners = new AbortController();
  private readonly stats: FrameStats = { drawCalls: 0, workMs: 0 };
  private override: MovementSettings | null = null;
  private mode: Mode = 'menu';
  private lastFrame = 0;
  private frameRequest = 0;
  private picturesDue = true;
  private isDisposed = false;

  constructor(canvas: HTMLCanvasElement, overlay: HTMLElement, map: SandboxMap, title: string) {
    this.canvas = canvas;
    this.map = map;
    this.stage = new Stage(canvas);
    this.stage.setMap(map);
    this.sandbox = new Sandbox(map, {
      onRoomChange: (room) => this.showRoom(room),
      onReset: () => this.hud.blink(),
      onStage: (stage, seconds) => this.hud.announce(`STAGE ${stage + 1}  ${score(seconds, 'time')}`),
      onScore: (event) => this.keepScore(event),
    });
    this.panel = new SettingsPanel(this.sandbox.room.definition.settings, this.saved.personal, {
      onMovement: (movement) => this.changeMovement(movement),
      onPersonal: (personal) => this.changePersonal(personal),
    });
    this.view = startView(this.sandbox);
    this.previews = new RoomPreviews(map, this.stage, canvas);
    this.menu = new Menu({
      title,
      rooms: map.rooms,
      pictureOf: (id) => this.previews.canvasOf(id),
      settingsPanel: this.panel.root,
      handlers: { onPlay: () => this.play(), onRoom: (id) => this.playRoom(id) },
    });
    overlay.append(this.hud.root, this.menu.root);
    this.applyPersonal(this.saved.personal);
    this.showRoom(this.sandbox.room);
    this.listen();
    this.openMenu();
  }

  /** Picks the room to start in, by its id in the address. Ignores ids that do not exist. */
  openRoom(id: string): void {
    const room = this.map.rooms.find(({ definition }) => definition.id === id);
    if (room === undefined) return;
    this.sandbox.enterRoom(room.definition.id);
    this.menu.show(room.definition.id, this.saved.best);
  }

  /** Stops everything and gives back what the graphics card holds. The elements stay with whoever made them. */
  dispose(): void {
    this.listeners.abort();
    cancelAnimationFrame(this.frameRequest);
    this.isDisposed = true;
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.hud.root.remove();
    this.menu.root.remove();
    this.stage.dispose();
  }

  // -- Modes ----------------------------------------------------------------

  private openMenu(): void {
    this.mode = 'menu';
    this.keys.clear();
    this.keys.apply(this.sandbox.player);
    if (document.pointerLockElement !== null) document.exitPointerLock();
    this.hud.root.hidden = true;
    this.previews.fitStage();
    this.menu.show(this.sandbox.room.definition.id, this.saved.best);
    this.requestFrame();
  }

  /** Starts once the browser hands over the mouse (see onLockChange). */
  private play(): void {
    this.menu.say('');
    void this.takeControls().then((result) => {
      if (result !== 'locked') this.menu.say(LOCK_MESSAGES[result]);
    });
  }

  private playRoom(id: RoomId): void {
    this.sandbox.enterRoom(id);
    this.play();
  }

  private closeMenu(): void {
    this.mode = 'playing';
    this.fitStage();
    this.menu.hide();
    this.hud.root.hidden = false;
    this.keys.clear();
    this.loop.reset();
    this.lastFrame = performance.now();
    this.requestFrame();
  }

  /** The mouse goes first: going fullscreen uses up the click that allows both. */
  private takeControls(): Promise<LockResult> {
    const mouse = this.lockPointer();
    void this.guard.take();
    return mouse;
  }

  /** Raw mouse counts where the browser offers them: no acceleration curve on the aim. */
  private async lockPointer(): Promise<LockResult> {
    if (document.pointerLockElement === this.canvas) return 'locked';
    try {
      await this.canvas.requestPointerLock({ unadjustedMovement: true });
      return 'locked';
    } catch (error) {
      if (errorName(error) !== 'NotSupportedError') return lockFailure(error);
    }
    try {
      await this.canvas.requestPointerLock();
      return 'locked';
    } catch (error) {
      return lockFailure(error);
    }
  }

  // -- Events ---------------------------------------------------------------

  private listen(): void {
    const { signal } = this.listeners;
    window.addEventListener('resize', () => {
      if (this.mode === 'playing') this.fitStage();
    }, { signal });
    window.addEventListener('blur', () => this.pause(), { signal });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.pause();
    }, { signal });
    document.addEventListener('pointerlockchange', () => this.onLockChange(), { signal });
    // Out of fullscreen the browser has its shortcuts back, so do not play on by surprise.
    document.addEventListener('fullscreenchange', () => {
      if (document.fullscreenElement === null) this.pause();
    }, { signal });
    document.addEventListener('mousemove', (event) => {
      if (!this.isAiming()) return;
      this.mouse.move(this.sandbox.player, event.movementX, event.movementY);
    }, { signal });
    window.addEventListener('wheel', (event) => this.onWheel(event), { passive: false, signal });
    window.addEventListener('keydown', (event) => this.onKeyDown(event), { signal });
    window.addEventListener('keyup', (event) => {
      if (COMMAND_KEYS.includes(event.code) && !this.guard.isSupported) this.keys.clear();
      else this.keys.release(event.code);
    }, { signal });
    // Another tab may have set a best score in the meantime.
    window.addEventListener('storage', () => {
      const { best, bestWithTeleports } = loadSaved();
      this.saved.best = best;
      this.saved.bestWithTeleports = bestWithTeleports;
    }, { signal });
    window.addEventListener('contextmenu', (event) => {
      if (this.mode === 'playing') event.preventDefault();
    }, { signal });
    // For browsers without the guard: ask before Ctrl+W or Cmd+W, duck and forward, closes the tab.
    window.addEventListener('beforeunload', (event) => {
      if (this.mode === 'playing' && this.sandbox.player.input.duck) event.preventDefault();
    }, { signal });
    this.canvas.addEventListener('mousedown', () => this.onMouseDown(), { signal });
  }

  private isAiming(): boolean {
    return this.mode === 'playing' && document.pointerLockElement === this.canvas;
  }

  private onLockChange(): void {
    this.mouse.restart();
    if (document.pointerLockElement === this.canvas) {
      if (this.mode === 'menu') this.closeMenu();
      return;
    }
    this.pause();
  }

  private pause(): void {
    if (this.mode === 'playing') this.openMenu();
  }

  private onMouseDown(): void {
    if (this.mode === 'playing' && !this.isAiming()) void this.takeControls();
  }

  /** Returns false for a key that does nothing with checkpoints here. */
  private useCheckpointKey({ code, repeat }: KeyboardEvent): boolean {
    if (code !== CHECKPOINT_KEY && code !== TELEPORT_KEY) return false;
    if (!this.isAiming() || this.sandbox.room.definition.checkpoints !== true) return false;
    if (repeat) return true;
    if (code === CHECKPOINT_KEY) this.setCheckpoint();
    else this.teleport();
    return true;
  }

  private setCheckpoint(): void {
    if (this.sandbox.setCheckpoint()) this.hud.checkpoints.lightCheckpoint();
    else this.hud.announce(CHECKPOINT_TEXT.needsGround);
  }

  private teleport(): void {
    if (!this.sandbox.teleport()) {
      this.hud.announce(CHECKPOINT_TEXT.needsCheckpoint);
      return;
    }
    this.hud.checkpoints.lightTeleport();
    this.hud.blink();
  }

  private onWheel(event: WheelEvent): void {
    if (!this.isAiming()) return;
    event.preventDefault();
    if (event.deltaY !== 0) this.keys.scroll();
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (this.mode === 'menu') {
      // The guard has Esc, so the page has to do what the browser would. A press that closed the settings is spent.
      if (event.code === MENU_KEY && !event.defaultPrevented) this.guard.leave();
      return;
    }
    // Under pointer lock the browser keeps Esc to itself, unless the guard is on.
    if (event.code === MENU_KEY) {
      event.preventDefault();
      this.pause();
      return;
    }
    // With the guard on, Ctrl and Cmd are only ever duck keys.
    const isShortcut = event.ctrlKey || event.metaKey;
    if (this.guard.isOn && isShortcut) event.preventDefault();
    const isReload = isShortcut && !this.guard.isOn;
    if (event.code === RESET_KEY && !isReload) {
      if (!event.repeat) this.sandbox.reset('player');
      return;
    }
    if (event.code === HUB_KEY && !isShortcut) {
      if (!event.repeat) this.sandbox.returnToHub();
      return;
    }
    if (this.useCheckpointKey(event) || this.keys.press(event.code)) event.preventDefault();
  }

  private fitStage(): void {
    this.stage.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio);
  }

  // -- Settings and scores --------------------------------------------------

  private showRoom(room: BuiltRoom): void {
    const { settings } = room.definition;
    const active = this.override ?? settings;
    this.hud.showRoom(room, this.saved);
    this.hud.showTuning(describeMovement(active));
    this.panel.showMovement(this.override, active);
  }

  private changeMovement(movement: MovementSettings | null): void {
    this.override = movement;
    this.sandbox.overrideMovement(movement);
    this.showRoom(this.sandbox.room);
  }

  private applyPersonal({ sensitivity, fov, tickRate }: PersonalSettings): void {
    this.sandbox.settings.sensitivity = sensitivity;
    this.sandbox.settings.fov = fov;
    this.sandbox.settings.tickRate = tickRate;
  }

  private changePersonal(personal: PersonalSettings): void {
    this.saved.personal = personal;
    this.applyPersonal(personal);
    storeSaved(this.saved);
    // The pictures show the field of view.
    this.picturesDue = true;
    this.requestFrame();
  }

  /** Every run can be the best. Runs without teleports also have a best of their own. */
  private keepScore({ roomId, value, teleports, falls }: ScoreEvent): void {
    const { definition } = this.sandbox.room;
    const { score: kind, checkpoints } = definition;
    const isPro = teleports === 0;
    const best = isPro ? this.saved.best[roomId] : bestOfAll(this.saved, roomId);
    const isBetter = best === undefined || (kind === 'distance' ? value > best : value < best);
    const counts = this.override === null && isBetter;
    if (counts) {
      (isPro ? this.saved.best : this.saved.bestWithTeleports)[roomId] = value;
      storeSaved(this.saved);
      this.hud.showBest(definition, this.saved);
    }
    const parts = [score(value, kind)];
    if (falls > 0) parts.push(count(falls, 'FALL'));
    if (!isPro) parts.push(count(teleports, 'TELEPORT'));
    else if (checkpoints === true) parts.push('PRO RUN');
    if (counts) parts.push('NEW BEST');
    this.hud.announce(parts.join('  '));
  }

  // -- Frames ---------------------------------------------------------------

  /** The menu draws a frame when something changed. Playing draws all of them. */
  private requestFrame(): void {
    if (this.frameRequest === 0 && !this.isDisposed) this.frameRequest = requestAnimationFrame(this.frame);
  }

  private readonly tick = (dt: number): void => {
    this.keys.apply(this.sandbox.player);
    this.sandbox.tick(dt);
  };

  private readonly frame = (now: number): void => {
    this.frameRequest = 0;
    const elapsed = Math.max(0, now - this.lastFrame) / 1000;
    this.lastFrame = now;
    if (this.mode === 'menu') this.drawMenu(now / 1000);
    else this.drawGame(elapsed, now / 1000);
  };

  private drawMenu(seconds: number): void {
    if (!this.picturesDue) return;
    this.picturesDue = false;
    this.previews.drawAll(seconds, this.saved.personal.fov);
  }

  private drawGame(elapsed: number, seconds: number): void {
    const started = performance.now();
    const { sandbox } = this;
    const alpha = this.loop.advance(elapsed, sandbox.settings.tickRate, this.tick);
    this.hud.update(sandbox, elapsed, this.stats);
    aimView(this.view, sandbox, alpha);
    this.stage.render(this.view, seconds);
    this.stats.drawCalls = this.stage.drawCalls;
    this.stats.workMs = performance.now() - started;
    this.requestFrame();
  }
}
