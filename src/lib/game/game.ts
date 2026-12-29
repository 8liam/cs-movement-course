import { createBoardSource } from '../../board/board-source';
import { BOARD_LIMITS } from '../../board/board-file.config';
import { SENT_TEXT } from '../../components/board-panel/board-panel.config';
import { CHECKPOINT_TEXT } from '../../components/checkpoint-panel/checkpoint-panel.config';
import type { Finish } from '../../components/finish-card/finish-card.types';
import { Hud } from '../../components/hud/hud.component';
import type { FrameStats } from '../../components/hud/hud.component';
import { stageReached } from '../../components/hud/hud.config';
import { MENU_TEXT } from '../../components/menu/menu.config';
import { Menu } from '../../components/menu/menu.component';
import { RunPanel } from '../../components/run-panel/run-panel.component';
import { RUN_TEXT, copied, meaning, unkept, unknownMap, watching } from '../../components/run-panel/run-panel.config';
import { keysFor } from '../../components/settings-panel/settings-panel.config';
import { SettingsPanel } from '../../components/settings-panel/settings-panel.component';
import { el } from '../../utils/dom';
import { score } from '../../utils/format';
import { HUB_KEY } from '../hub/hub.config';
import { KeyState } from '../input/key-state';
import { MouseLook } from '../input/mouse-look';
import { ShortcutGuard, browserPage } from '../input/shortcut-guard';
import {
  CHECKPOINT_KEY,
  COMMAND_KEYS,
  MENU_KEY,
  RESET_KEY,
  SEND_KEYS,
  TELEPORT_KEY,
  TRAINER_KEY,
  WATCH_KEY,
} from '../input/input.config';
import { FixedLoop } from '../loop/fixed-loop';
import type { BuiltRoom, SandboxMap } from '../map/map.types';
import { Stage } from '../render/stage';
import type { View } from '../render/stage.types';
import { Ghost } from '../replay/ghost';
import { LiveRun } from '../replay/live-run';
import { REPLAY_LIMITS, REPLAY_MESSAGES } from '../replay/replay.config';
import { decodeReplay, fromReplayFile, toReplayFile } from '../replay/replay-codec';
import { ReplayError } from '../replay/replay-error';
import type { Replay } from '../replay/replay.types';
import type { MovementSettings, RoomId } from '../room/room.types';
import { tickRateOf } from '../room/tick-rate';
import type { Sandbox } from '../sandbox/sandbox';
import type { ScoreEvent } from '../sandbox/sandbox.types';
import { PHYSICS_VERSION } from '../sandbox/sandbox.config';
import { StrafeTrainer } from '../trainer/strafe-trainer';
import { bestOf, keepBest, loadSaved, settleBest, storeSaved } from '../storage/storage';
import type { PersonalSettings, RoomBest } from '../storage/storage';
import { aimView, startView } from './aim-view';
import { REVOKE_MS, RUN_IN_ADDRESS, fileNameOf } from './game.config';
import { Leaderboard } from './leaderboard';
import { RoomPreviews } from './room-previews';
import { describeMovement, describeScore } from './run-text';
import { RunShelf, fastestOf, kindOf, readRun, timesOf } from './run-shelf';
import type { KeptRun } from './run-shelf';
import { StageTimes } from './stage-times';
import type { StageRun } from './stage-times';
import { Watch } from './watch';

type Mode = 'menu' | 'playing' | 'watching';
/** busy: asked too soon after Esc, so a second click works. refused: it never will here. */
type LockResult = 'locked' | 'busy' | 'refused';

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

function problemOf(error: unknown): string {
  return error instanceof ReplayError ? error.message : REPLAY_MESSAGES.broken;
}

/** The other page gets no hold of this one. */
function openPage(address: string): void {
  const page = window.open(address, '_blank');
  if (page !== null) page.opener = null;
}

/** A best run by its score alone: what it was, and what it was better than. */
interface NewBest {
  readonly text: string;
  readonly before: number | undefined;
}

/** A best run that the player has not gone on from yet. */
interface Finished {
  readonly run: KeptRun;
  readonly before: number | undefined;
}

export interface GameOptions {
  readonly canvas: HTMLCanvasElement;
  readonly overlay: HTMLElement;
  readonly map: SandboxMap;
  /** The hash of each room, by its id. A room without one plays, but keeps no runs. */
  readonly hashes: ReadonlyMap<RoomId, string>;
  readonly title: string;
  /** The repository with the boards, as `owner/repository`. False for none. */
  readonly leaderboard: string | false;
}

/** Ties the headless sandbox to the page: frames, mouse, keys, menu and HUD. */
export class Game {
  private readonly canvas: HTMLCanvasElement;
  private readonly map: SandboxMap;
  /** By id of the room. */
  private readonly hashes: ReadonlyMap<RoomId, string>;
  private readonly live: LiveRun;
  private readonly stage: Stage;
  private readonly hud = new Hud();
  private readonly menu: Menu;
  private readonly panel: SettingsPanel;
  private readonly runPanel: RunPanel;
  private readonly leaderboard: Leaderboard;
  private readonly keys = new KeyState();
  private readonly mouse = new MouseLook();
  private readonly guard = new ShortcutGuard(browserPage());
  private readonly loop = new FixedLoop();
  private readonly previews: RoomPreviews;
  private readonly saved = loadSaved();
  private readonly shelf = new RunShelf();
  private readonly trainer = new StrafeTrainer();
  private readonly stageTimes = new StageTimes({
    runsOf: (hash) => this.shelf.of(hash),
    rivalIn: (hash) => this.leaderboard.rivalIn(hash),
    leaderIn: (hash, kind) => this.leaderboard.leaderIn(hash, kind),
    playLeader: (kind, entry) => this.leaderboard.playBeside(kind, entry),
    bests: () => this.saved.stages,
    store: () => storeSaved({ ...this.saved, personal: loadSaved().personal }),
  });
  private readonly view: View;
  /** Ends every listener on the page. */
  private readonly listeners = new AbortController();
  private readonly stats: FrameStats = { drawCalls: 0, workMs: 0 };
  private override: MovementSettings | null = null;
  private mode: Mode = 'menu';
  private watch: Watch | null = null;
  private ghost: Ghost | null = null;
  /** Waits for its replay, which comes right after it. */
  private newBest: NewBest | null = null;
  private finished: Finished | null = null;
  private lastFrame = 0;
  private frameRequest = 0;
  private picturesDue = true;
  private isDisposed = false;

  constructor({ canvas, overlay, map, hashes, title, leaderboard }: GameOptions) {
    this.canvas = canvas;
    this.map = map;
    this.hashes = hashes;
    this.stage = new Stage(canvas);
    this.stage.setMap(map);
    this.live = new LiveRun({
      map,
      hands: this.saved.personal,
      hashOf: (room) => this.hashOf(room),
      events: {
        onRoomChange: (room) => this.showRoom(room),
        onReset: () => this.hud.blink(),
        onPlace: () => this.trainer.place(),
        onStage: (stage, seconds) => this.hud.announceSplit(stageReached(stage, seconds), this.stageTimes.reach(this.stageRun), this.hasCheckpoints),
        onScore: (event) => this.keepScore(event),
        onCheckpoint: (worked) => this.showCheckpoint(worked),
        onTeleport: (worked) => this.showTeleport(worked),
        onReplay: (replay) => void this.keepReplay(replay),
        onUnkept: ({ value }) => this.hud.announce(unkept(value)),
        onTooLong: () => this.hud.announce(RUN_TEXT.tooLong),
      },
    });
    const hasHub = map.rooms.length > 1;
    const hasCheckpoints = map.rooms.some(({ definition }) => definition.checkpoints === true);
    this.panel = new SettingsPanel(this.sandbox.room.definition.settings, this.saved.personal, keysFor(hasHub, hasCheckpoints), {
      onMovement: (movement) => this.changeMovement(movement),
      onPersonal: (personal) => this.changePersonal(personal),
    });
    this.runPanel = new RunPanel({
      onSubmit: (run) => void this.leaderboard.submit(run),
      onWatch: (run) => this.startWatching(run),
      onCopy: (run) => void this.copyLink(run),
      onSave: (run) => this.saveFile(run),
      onOpen: (file) => void this.openFile(file),
    });
    this.leaderboard = new Leaderboard(leaderboard === false ? null : createBoardSource(leaderboard), {
      say: (message) => this.menu.say(message),
      watch: (run) => {
        // The menu may be gone by the time the run is there.
        if (this.mode === 'menu' && !this.isDisposed) this.startWatching(run);
      },
      onRival: () => this.haunt(),
      onBoard: () => {
        this.showFinish();
        this.showAuthor();
      },
      onDraw: () => this.showOwnRuns(),
      person: () => this.saved.person,
      onArrived: (place, person) => {
        this.saved.person = person;
        storeSaved({ ...this.saved, personal: loadSaved().personal });
        if (this.mode === 'playing' && !this.isDisposed) this.hud.announce(SENT_TEXT.toast(place));
      },
      copyLink: (run) => void this.copyLink(run),
      copy: (text) => navigator.clipboard.writeText(text),
      open: openPage,
    });
    this.view = startView(this.sandbox);
    this.previews = new RoomPreviews(map, this.stage, canvas);
    this.menu = new Menu({
      title,
      rooms: map.rooms,
      pictureOf: (id) => this.previews.canvasOf(id),
      settingsPanel: this.panel.root,
      sentPanel: this.leaderboard.panel.sentRoot,
      runPanel: this.runPanel.root,
      boardPanel: this.leaderboard.panel.root,
      runOpener: this.runPanel.opener,
      handlers: { onPlay: () => this.play(), onRoom: (id) => this.playRoom(id) },
    });
    overlay.append(this.hud.root, this.menu.root);
    this.sandbox.settings.fov = this.saved.personal.fov;
    this.hud.trainer.turn(this.saved.personal.trainer);
    this.showRoom(this.sandbox.room);
    this.listen();
    this.openMenu();
  }

  private get sandbox(): Sandbox {
    return this.live.sandbox;
  }

  /** What stands after the # of an address: the id of a map, or a run to watch. */
  openAddress(hash: string): void {
    const address = hash.replace(/^#/, '');
    if (!address.startsWith(RUN_IN_ADDRESS)) {
      this.openRoom(address);
      return;
    }
    // Gone from the address, so that the same link works again and a reload is a fresh start.
    history.replaceState(null, '', location.pathname + location.search);
    void this.openRun(() => address.slice(RUN_IN_ADDRESS.length));
  }

  /** Picks the room to start in, by its id in the address. Ignores ids that do not exist. */
  openRoom(id: string): void {
    const room = this.map.rooms.find(({ definition }) => definition.id === id);
    if (room === undefined) return;
    this.sandbox.enterRoom(room.definition.id);
    this.showMenu();
  }

  /** Stops everything and gives back what the graphics card holds. The elements stay with whoever made them. */
  dispose(): void {
    this.listeners.abort();
    cancelAnimationFrame(this.frameRequest);
    this.isDisposed = true;
    this.leaderboard.dispose();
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
    this.stopWatching();
    this.stage.showGhost(null);
    this.showFinish();
    if (document.pointerLockElement !== null) document.exitPointerLock();
    this.hud.root.hidden = true;
    this.fitStage();
    this.showMenu();
  }

  private showMenu(): void {
    this.menu.show(this.sandbox.room.definition.id, (room) => this.bestOf(room).pro);
    this.showAuthor();
    this.showOwnRuns();
    void this.leaderboard.enter(this.sandbox.room, this.hashOf(this.sandbox.room));
    this.requestFrame();
  }

  private showAuthor(): void {
    this.menu.showAuthor(this.leaderboard.authorOf(this.hashOf(this.sandbox.room)));
  }

  private showOwnRuns(): void {
    this.runPanel.show(this.shelf.of(this.hashOf(this.sandbox.room)), this.hasCheckpoints, (run) => this.leaderboard.canSubmit(run));
  }

  /** Starts once the browser hands over the mouse (see onLockChange). */
  private play(): void {
    this.menu.say('');
    void this.takeControls().then((result) => {
      if (result !== 'locked') this.menu.sayAtPlay(LOCK_MESSAGES[result]);
    });
  }

  private playRoom(id: RoomId): void {
    this.sandbox.enterRoom(id);
    this.play();
  }

  private closeMenu(mode: Exclude<Mode, 'menu'>): void {
    this.mode = mode;
    this.fitStage();
    this.menu.hide();
    this.hud.root.hidden = false;
    this.keys.clear();
    this.loop.reset();
    this.lastFrame = performance.now();
    this.showFinish();
    this.requestFrame();
  }

  /**
   * The mouse goes first and has to be there: going fullscreen uses up the click that allows both, and on Linux
   * the mouse is asked for twice.
   */
  private async takeControls(): Promise<LockResult> {
    const mouse = await this.lockPointer();
    if (mouse === 'locked') void this.guard.take();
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
      this.fitStage();
      this.requestFrame();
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
      this.mouse.move(this.live, event.movementX, event.movementY);
    }, { signal });
    window.addEventListener('wheel', (event) => this.onWheel(event), { passive: false, signal });
    window.addEventListener('keydown', (event) => this.onKeyDown(event), { signal });
    window.addEventListener('keyup', (event) => {
      if (COMMAND_KEYS.includes(event.code) && !this.guard.isSupported) this.keys.clear();
      else this.keys.release(event.code);
    }, { signal });
    // Another tab may have set a best score in the meantime.
    window.addEventListener('storage', () => {
      const { person, login, pro, tp, best, bestWithTeleports, stages } = loadSaved();
      Object.assign(this.saved, { person, login, pro, tp, best, bestWithTeleports, stages });
    }, { signal });
    // A link to a run, pasted into the address of a course that is open already.
    window.addEventListener('hashchange', () => {
      if (location.hash.startsWith(`#${RUN_IN_ADDRESS}`)) this.openAddress(location.hash);
    }, { signal });
    window.addEventListener('dragover', (event) => event.preventDefault(), { signal });
    window.addEventListener('drop', (event) => {
      event.preventDefault();
      const file = event.dataTransfer?.files[0];
      if (file !== undefined) void this.openFile(file);
    }, { signal });
    window.addEventListener('contextmenu', (event) => {
      if (this.mode === 'playing') event.preventDefault();
    }, { signal });
    // For browsers without the guard: ask before Ctrl+W or Cmd+W, duck and forward, closes the tab.
    window.addEventListener('beforeunload', (event) => {
      if (this.mode === 'playing' && this.sandbox.player.input.duck) event.preventDefault();
    }, { signal });
    this.canvas.addEventListener('mousedown', () => this.onMouseDown(), { signal });
    // The graphics of the computer started again. Pictures from in between are empty.
    this.canvas.addEventListener('webglcontextrestored', () => {
      this.picturesDue = true;
      this.requestFrame();
    }, { signal });
  }

  private isAiming(): boolean {
    return this.mode === 'playing' && document.pointerLockElement === this.canvas;
  }

  private onLockChange(): void {
    this.mouse.restart();
    if (document.pointerLockElement === this.canvas) {
      if (this.mode === 'menu') this.closeMenu('playing');
      return;
    }
    if (this.mode === 'watching') this.openMenu();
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
    if (!this.isAiming() || !this.hasCheckpoints) return false;
    if (repeat) return true;
    // The next tick does it, so that a replay can do it at the same moment.
    if (code === CHECKPOINT_KEY) this.live.setCheckpoint();
    else this.live.teleport();
    return true;
  }

  private showCheckpoint(worked: boolean): void {
    if (worked) this.hud.checkpoints.lightCheckpoint();
    else this.hud.announce(CHECKPOINT_TEXT.needsGround);
  }

  private showTeleport(worked: boolean): void {
    if (!worked) {
      this.hud.announce(this.sandbox.hasCheckpoint ? CHECKPOINT_TEXT.blocked : CHECKPOINT_TEXT.needsCheckpoint);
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
    // In the menu Ctrl and Cmd are not duck keys, and with V they paste.
    const isPaste = this.mode === 'menu' && (event.ctrlKey || event.metaKey);
    if (event.code === WATCH_KEY && !event.repeat && !isPaste) {
      event.preventDefault();
      this.toggleWatching();
      return;
    }
    if (SEND_KEYS.includes(event.code) && this.useSendKey(event)) return;
    if (this.mode === 'menu') {
      // The guard has Esc, so the page has to do what the browser would. A press that closed the settings is spent.
      if (event.code === MENU_KEY && !event.defaultPrevented) this.guard.leave();
      return;
    }
    // Under pointer lock the browser keeps Esc to itself, unless the guard is on.
    if (event.code === MENU_KEY) {
      event.preventDefault();
      this.openMenu();
      return;
    }
    if (event.code === TRAINER_KEY && !event.ctrlKey && !event.metaKey) {
      if (!event.repeat) this.toggleTrainer();
      return;
    }
    if (this.mode === 'watching') {
      if (event.code === RESET_KEY && !event.ctrlKey && !event.metaKey) this.watch?.restart();
      return;
    }
    // With the guard on, Ctrl and Cmd are only ever duck keys.
    const isShortcut = event.ctrlKey || event.metaKey;
    if (this.guard.isOn && isShortcut) event.preventDefault();
    const isReload = isShortcut && !this.guard.isOn;
    if (event.code === RESET_KEY && !isReload) {
      if (!event.repeat) {
        this.endFinish();
        this.sandbox.reset('player');
      }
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
    this.endFinish();
    const { settings } = room.definition;
    const active = this.override ?? settings;
    this.hud.showRoom(room, this.bestOf(room));
    this.hud.showTuning(describeMovement(active));
    this.panel.showMovement(this.override, active);
    void this.loadRuns(room);
  }

  private changeMovement(movement: MovementSettings | null): void {
    this.override = movement;
    this.live.setMovement(movement);
    this.showRoom(this.sandbox.room);
    // The player is back at the start, and the menu shows the map from there.
    this.requestFrame();
  }

  private changePersonal(personal: PersonalSettings): void {
    this.saved.personal = personal;
    this.sandbox.settings.fov = personal.fov;
    this.live.setHands(personal);
    this.hud.trainer.turn(personal.trainer);
    this.haunt();
    storeSaved(this.saved);
    // The pictures show the field of view.
    this.picturesDue = true;
    this.requestFrame();
  }

  /** Changes nothing else, so a run goes on. */
  private toggleTrainer(): void {
    const personal = { ...this.saved.personal, trainer: !this.saved.personal.trainer };
    this.saved.personal = personal;
    this.panel.showPersonal(personal);
    this.hud.trainer.turn(personal.trainer);
    storeSaved(this.saved);
  }

  /** Who plays, for the times at the stages. Times with other movement settings count for nothing. */
  private get stageRun(): StageRun {
    const { room, run } = this.sandbox;
    return { room, run, hash: this.override === null ? this.hashOf(room) : undefined };
  }

  private keepScore(event: ScoreEvent): void {
    const { room } = this.sandbox;
    const { score: kind } = room.definition;
    const { pro, tp } = this.bestOf(room);
    const isBest = this.override === null && keepBest(this.saved, this.hashOf(room), kind, event);
    if (isBest) {
      // The settings may have been changed in another tab, and this is only about the score.
      storeSaved({ ...this.saved, personal: loadSaved().personal });
      this.hud.showBest(room.definition, this.bestOf(room));
    }
    const parts = describeScore(event, room.definition);
    if (isBest) parts.push('NEW BEST');
    const text = parts.join('  ');
    if (kind !== 'time') {
      this.hud.announce(text);
      return;
    }
    const { split, table } = this.stageTimes.finish(this.stageRun);
    this.hud.showStages(table, this.hasCheckpoints);
    if (isBest) this.newBest = { text, before: event.teleports === 0 ? pro : tp };
    else this.hud.announceSplit(text, split, this.hasCheckpoints);
  }

  // -- Runs -----------------------------------------------------------------

  private hashOf({ definition }: BuiltRoom): string | undefined {
    return this.hashes.get(definition.id);
  }

  private get hasCheckpoints(): boolean {
    return this.sandbox.room.definition.checkpoints === true;
  }

  private bestOf(room: BuiltRoom): RoomBest {
    return bestOf(this.saved, this.hashOf(room));
  }

  private async loadRuns(room: BuiltRoom): Promise<void> {
    this.ghost = null;
    this.hud.showWatchHint(false);
    const hash = this.hashOf(room);
    void this.leaderboard.enter(room, hash);
    if (hash !== undefined) await this.shelf.load(room, hash);
    if (this.isDisposed) return;
    this.settleScores(room);
    if (room === this.sandbox.room) this.showRuns();
  }

  /** The scores follow the runs, which another page may have changed. */
  private settleScores(room: BuiltRoom): void {
    const hash = this.hashOf(room);
    if (hash !== undefined) this.stageTimes.learn(room, hash);
    if (hash === undefined || !settleBest(this.saved, hash, room.definition.score, timesOf(this.shelf.of(hash)))) return;
    storeSaved({ ...this.saved, personal: loadSaved().personal });
    if (room === this.sandbox.room) this.hud.showBest(room.definition, this.bestOf(room));
  }

  private async keepReplay(replay: Replay): Promise<void> {
    const { room } = this.sandbox;
    const { newBest } = this;
    this.newBest = null;
    try {
      const { run, isStored } = await this.shelf.keep(room, replay);
      if (newBest !== null && room === this.sandbox.room && this.sandbox.run.phase === 'finished') {
        this.finished = { run, before: newBest.before };
        this.showFinish();
        // Whoever went on already gets the short message.
      } else if (newBest !== null) this.hud.announce(newBest.text);
      if (!isStored) this.hud.announce(RUN_TEXT.notStored);
    } catch (error) {
      this.hud.announce(newBest === null ? problemOf(error) : `${newBest.text}\n${problemOf(error)}`);
    }
    this.settleScores(room);
    if (room === this.sandbox.room) this.showRuns();
  }

  /** Everywhere the runs of this room are seen. */
  private showRuns(): void {
    const runs = this.shelf.of(this.hashOf(this.sandbox.room));
    this.hud.showWatchHint(fastestOf(runs) !== null);
    this.showOwnRuns();
    this.haunt();
  }

  /** The card with the best run that was just finished, while the player stands behind the finish. */
  private showFinish(): void {
    const { finished, mode } = this;
    if (finished === null || mode !== 'playing') {
      this.hud.showFinish(null);
      return;
    }
    const { run, before } = finished;
    const { ticks, teleports, falls } = run.result;
    const placing = this.leaderboard.placing(run);
    this.hud.showFinish({
      kind: kindOf(run.result),
      hasCheckpoints: this.hasCheckpoints,
      ticks,
      tickRate: tickRateOf(this.sandbox.room.definition),
      teleports,
      falls,
      before,
      rival: this.rivalOnCard(),
      placing,
      sending: this.sendingOf(run),
    });
  }

  private rivalOnCard(): Finish['rival'] {
    const rival = this.leaderboard.rivalIn(this.hashOf(this.sandbox.room));
    return rival === null ? null : { login: rival.login, ticks: rival.run.result.ticks };
  }

  /** Whether this run can go to the leaderboard, or why not. */
  private sendingOf(run: KeptRun): Finish['sending'] {
    const placing = this.leaderboard.placing(run);
    if (placing === null) return null;
    if (placing.own !== null && placing.own.ticks <= run.result.ticks) return 'slower';
    return run.text.length > BOARD_LIMITS.run ? 'too-long' : 'possible';
  }

  private endFinish(): void {
    if (this.finished === null) return;
    this.finished = null;
    this.showFinish();
  }

  /** Sends the run on the card. The menu says what is left to do. */
  private useSendKey(event: KeyboardEvent): boolean {
    // The key is still down when the menu is there, and would press the button in it.
    if (event.repeat) {
      event.preventDefault();
      return true;
    }
    const { finished, mode } = this;
    if (mode !== 'playing' || finished === null || this.sendingOf(finished.run) !== 'possible') return false;
    event.preventDefault();
    this.endFinish();
    this.openMenu();
    void this.leaderboard.submit(finished.run);
    return true;
  }

  /** The run that the player picked to race as a ghost, or else their best one, unless they want none. */
  private haunt(): void {
    const { room } = this.sandbox;
    const hash = this.hashOf(room);
    const run = this.leaderboard.rivalIn(hash)?.run ?? (this.saved.personal.ghost ? fastestOf(this.shelf.of(hash)) : null);
    const lead = run?.result.firstTickRunning ?? null;
    this.ghost = run === null || lead === null ? null : new Ghost(room, run.replay, lead);
  }

  private toggleWatching(): void {
    if (this.mode === 'watching') {
      this.stopWatching();
      if (document.pointerLockElement === this.canvas) this.closeMenu('playing');
      else this.openMenu();
      return;
    }
    const best = (this.mode === 'playing' ? this.finished?.run : undefined) ?? fastestOf(this.shelf.of(this.hashOf(this.sandbox.room)));
    if (best !== null) this.startWatching(best);
    else if (this.mode === 'menu') this.menu.say(RUN_TEXT.nothingToWatch);
    else this.hud.announce(RUN_TEXT.nothingToWatch);
  }

  /** The run of the player waits where it is, and goes on after it. */
  private startWatching(run: KeptRun): void {
    const { room } = this.sandbox;
    const { finished, seconds } = run.result;
    this.stage.showGhost(null);
    this.trainer.clear();
    this.watch = new Watch(room, run, {
      onReset: () => this.hud.blink(),
      onPlace: () => this.trainer.place(),
      beforeTick: ({ player }) => this.trainer.beforeTick(player),
      afterTick: ({ player }) => this.trainer.afterTick(player),
      onStage: (stage, time) => this.hud.announce(stageReached(stage, time)),
      onEnd: () => {
        if (finished) this.hud.announce(score(seconds, 'time'));
      },
    });
    this.closeMenu('watching');
    this.hud.showRoom(room, this.bestOf(room));
    this.hud.showWatchHint(false);
    this.hud.showWatching([watching(finished, seconds), RUN_TEXT.stop, meaning(finished, seconds)]);
  }

  private stopWatching(): void {
    if (this.watch === null) return;
    this.watch = null;
    this.trainer.clear();
    this.hud.showWatching([]);
    this.hud.showRoom(this.sandbox.room, this.bestOf(this.sandbox.room));
    this.hud.showWatchHint(fastestOf(this.shelf.of(this.hashOf(this.sandbox.room))) !== null);
  }

  /** Reads a run from anywhere, finds its map and plays it. Says why when it can not. */
  private async openRun(textOf: () => string | Promise<string>): Promise<void> {
    try {
      const text = await textOf();
      const { header } = await decodeReplay(text);
      const room = this.map.rooms.find((candidate) => this.hashOf(candidate) === header.hash);
      if (room === undefined) {
        const isKnown = this.map.rooms.some(({ definition }) => definition.id === header.map);
        const reason = header.physics === PHYSICS_VERSION ? 'other-map' : 'other-physics';
        this.sayInMenu(isKnown ? REPLAY_MESSAGES[reason] : unknownMap(header.map));
        return;
      }
      const run = await readRun(room, header.hash, text);
      if (this.isDisposed) return;
      if (room !== this.sandbox.room) this.sandbox.enterRoom(room.definition.id);
      this.stopWatching();
      this.startWatching(run);
    } catch (error) {
      this.sayInMenu(problemOf(error));
    }
  }

  private openFile(file: File): Promise<void> {
    return this.openRun(async () => {
      if (file.size > REPLAY_LIMITS.file) throw new ReplayError('too-big');
      return fromReplayFile(await file.text());
    });
  }

  private sayInMenu(message: string): void {
    if (this.isDisposed) return;
    if (this.mode !== 'menu') this.openMenu();
    this.menu.say(message);
  }

  private async copyLink({ text }: KeptRun): Promise<void> {
    const link = `${location.origin}${location.pathname}${location.search}#${RUN_IN_ADDRESS}${text}`;
    try {
      await navigator.clipboard.writeText(link);
      this.menu.say(copied(link));
    } catch {
      this.menu.say(RUN_TEXT.copyFailed);
    }
  }

  private saveFile({ text, replay, result }: KeptRun): void {
    const url = URL.createObjectURL(new Blob([toReplayFile(text)], { type: 'application/json' }));
    const link = el('a');
    link.href = url;
    link.download = fileNameOf(replay.header.map, result.ticks);
    link.click();
    // The download has the file by then.
    setTimeout(() => URL.revokeObjectURL(url), REVOKE_MS);
  }

  // -- Frames ---------------------------------------------------------------

  /** The menu draws a frame when something changed. Playing draws all of them. */
  private requestFrame(): void {
    if (this.frameRequest === 0 && !this.isDisposed) this.frameRequest = requestAnimationFrame(this.frame);
  }

  private readonly tick = (): void => {
    this.keys.apply(this.sandbox.player);
    this.trainer.beforeTick(this.sandbox.player);
    this.live.tick();
    this.trainer.afterTick(this.sandbox.player);
  };

  private readonly frame = (now: number): void => {
    this.frameRequest = 0;
    const elapsed = Math.max(0, now - this.lastFrame) / 1000;
    this.lastFrame = now;
    if (this.mode === 'menu') this.drawMenu(now / 1000);
    else if (this.watch !== null) this.drawWatch(this.watch, elapsed, now / 1000);
    else this.drawGame(elapsed, now / 1000);
  };

  /** The map from where the player stands. Before that the pictures of a course with several maps, on the same canvas. */
  private drawMenu(seconds: number): void {
    if (this.picturesDue && this.map.rooms.length > 1) {
      this.previews.fitStage();
      this.previews.drawAll(seconds, this.saved.personal.fov);
      this.fitStage();
    }
    this.picturesDue = false;
    aimView(this.view, this.sandbox, 1);
    this.stage.render(this.view, seconds);
  }

  private drawGame(elapsed: number, seconds: number): void {
    const started = performance.now();
    const { sandbox } = this;
    const alpha = this.loop.advance(elapsed, sandbox.settings.tickRate, this.tick);
    if (sandbox.run.phase === 'running') this.endFinish();
    if (sandbox.run.phase !== 'finished') this.hud.showStages(null, false);
    this.stageTimes.prepare(this.stageRun);
    this.hud.update(sandbox, elapsed, this.stats);
    this.hud.trainer.update(this.trainer, sandbox.settings.tickRate, elapsed);
    aimView(this.view, sandbox, alpha);
    this.drawGhost(alpha);
    this.render(started, seconds);
  }

  private drawWatch(watch: Watch, elapsed: number, seconds: number): void {
    const started = performance.now();
    watch.draw(this.view, elapsed, this.saved.personal.fov);
    this.hud.update(watch.sandbox, elapsed, this.stats);
    this.hud.trainer.update(this.trainer, watch.sandbox.settings.tickRate, elapsed);
    this.render(started, seconds);
  }

  /** Before the clock starts, the ghost gets ready out of sight. */
  private drawGhost(alpha: number): void {
    const { ghost, sandbox } = this;
    const { run, settings } = sandbox;
    const isRacing = run.phase === 'running' || run.phase === 'finished';
    const clock = isRacing ? sandbox.seconds - (1 - alpha) / settings.tickRate : 0;
    const isThere = ghost?.follow(clock) === true && isRacing;
    this.stage.showGhost(isThere ? ghost.spot : null);
  }

  private render(started: number, seconds: number): void {
    this.stage.render(this.view, seconds);
    this.stats.drawCalls = this.stage.drawCalls;
    this.stats.workMs = performance.now() - started;
    this.requestFrame();
  }
}
