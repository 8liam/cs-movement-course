import type { Board } from '../../board/board-file';
import { createBoardSource } from '../../board/board-source';
import type { BoardSource } from '../../board/board-source';
import { timeOf } from '../../components/board-panel/board-panel.config';
import { unknownMap } from '../../components/run-panel/run-panel.config';
import { MapList } from '../../components/viewer/map-list.component';
import { RunsSheet } from '../../components/viewer/runs-sheet.component';
import { ViewerPanel } from '../../components/viewer/viewer-panel.component';
import { NO_BOARD_TEXT, VIEWER_TEXT } from '../../components/viewer/viewer.config';
import type { GameOptions } from '../game/game';
import { aimView, startView } from '../game/aim-view';
import { FixedLoop } from '../loop/fixed-loop';
import type { BuiltRoom } from '../map/map.types';
import { openRoom } from '../overlook/open-room';
import { Stage } from '../render/stage';
import type { View } from '../render/stage.types';
import type { GhostSpot } from '../replay/ghost';
import { checkBelongs } from '../replay/play-replay';
import { decodeReplay } from '../replay/replay-codec';
import { ReplayError } from '../replay/replay-error';
import { REPLAY_MESSAGES } from '../replay/replay.config';
import { HUB_ID } from '../room/room.config';
import type { RoomId } from '../room/room.types';
import { perSecond, tickRateOf } from '../room/tick-rate';
import { PHYSICS_VERSION } from '../sandbox/sandbox.config';
import { FollowCamera } from './follow-camera';
import { Orbit } from './orbit';
import { fovFor } from './phone-fov';
import { askForBoard, loadRanked } from './run-loader';
import type { LoadedRun } from './run-loader';
import { RunTrack } from './run-track';
import { LONGEST_LINK, ORBIT, PHONE_PIXEL_RATIO, PREPARE_MS, PREPARE_TICKS } from './viewer.config';
import type { Speed } from './viewer.config';
import { ScreenGuard } from './wake-lock';
import { linkTo, startFor } from './what-to-show';
import type { Ranked } from './what-to-show';

/** A run that is on, or about to be. */
interface Showing {
  readonly track: RunTrack;
  readonly loaded: LoadedRun;
  /** Its place on the board. Null for one from an address. */
  readonly ranked: Ranked | null;
}

/** For devices without a mouse: shows the runs of a map, or flies around it when there are none. */
export class Viewer {
  private readonly canvas: HTMLCanvasElement;
  private readonly rooms: readonly BuiltRoom[];
  private readonly hashes: ReadonlyMap<RoomId, string>;
  private readonly source: BoardSource | null;
  private readonly stage: Stage;
  private readonly panel: ViewerPanel;
  private readonly sheet: RunsSheet;
  private readonly list: MapList;
  private readonly guard = new ScreenGuard();
  private readonly loop = new FixedLoop();
  private readonly follow = new FollowCamera();
  private readonly spot: GhostSpot = { x: 0, y: 0, z: 0, height: 0 };
  /** Ends every listener on the page. */
  private readonly listeners = new AbortController();
  private room: BuiltRoom | null = null;
  private board: Board | null = null;
  private orbit: Orbit | null = null;
  private showing: Showing | null = null;
  /** Made anew for each frame of a run. */
  private view: View | null = null;
  private speed: Speed = 1;
  private isBehind = false;
  private isPlaying = false;
  /** A finger on the bar stops the run, and it goes on after that. */
  private playsAfterPull = false;
  /** Goes up with everything that is opened. Answers for what was opened before come too late. */
  private visit = 0;
  private lastFrame = 0;
  private frameRequest = 0;
  private isDisposed = false;

  constructor({ canvas, overlay, map, hashes, title, leaderboard }: GameOptions) {
    this.canvas = canvas;
    // The hall with the portals is only for walking.
    this.rooms = map.rooms.filter(({ definition }) => definition.id !== HUB_ID);
    this.hashes = hashes;
    this.source = leaderboard === false ? null : createBoardSource(leaderboard);
    this.stage = new Stage(canvas);
    this.panel = new ViewerPanel(this.rooms.length > 1, {
      onPlay: () => this.togglePlaying(),
      onRestart: () => this.restart(),
      onSpeed: (speed) => this.setSpeed(speed),
      onCamera: () => this.switchCamera(),
      onShare: () => void this.share(true),
      onSendMe: () => void this.share(false),
      onRuns: () => this.openRuns(),
      onMaps: () => this.goTo(''),
      onRetry: () => {
        if (this.room !== null) void this.openRecord(this.room, true);
      },
      onStart: () => {
        this.playsAfterPull = this.isPlaying;
        this.setPlaying(false);
      },
      onMove: (tick) => this.seek(tick),
      onEnd: () => this.setPlaying(this.playsAfterPull && this.showing?.track.isOver !== true),
    });
    this.sheet = new RunsSheet((run) => void this.openRanked(run));
    this.list = new MapList(title, this.rooms.map(({ definition }) => definition), (id) => this.goTo(id));
    overlay.classList.add('is-viewer');
    overlay.append(this.panel.root, this.list.root, this.sheet.root);
    this.panel.showSpeed(this.speed);
    this.panel.showCamera(this.isBehind);
    this.fitStage();
    this.listen();
  }

  /** What stands after the # of an address: the id of a map, or a run to watch. */
  openAddress(hash: string): void {
    const start = startFor(hash, this.rooms.map(({ definition }) => definition.id));
    if (start.kind === 'run') void this.openShared(start.text);
    else if (start.kind === 'map') this.openRoom(start.id);
    else this.openList();
  }

  /** Through the address, so that the button of the phone that goes back leads to where one was. */
  private goTo(id: string): void {
    if (location.hash === (id === '' ? '' : `#${id}`)) this.openAddress(location.hash);
    else location.hash = id;
  }

  /** Shows the record of a map. Ignores ids that do not exist. */
  openRoom(id: string): void {
    const room = this.rooms.find(({ definition }) => definition.id === id);
    if (room !== undefined) void this.openRecord(room);
  }

  dispose(): void {
    this.isDisposed = true;
    this.visit++;
    this.listeners.abort();
    cancelAnimationFrame(this.frameRequest);
    this.guard.set(false);
    this.panel.dispose();
    for (const { root } of [this.panel, this.list, this.sheet]) root.remove();
    this.stage.dispose();
  }

  // -- What is shown ---------------------------------------------------------

  private openList(message?: string): void {
    this.visit++;
    this.setPlaying(false);
    this.room = null;
    this.orbit = null;
    this.showing = null;
    this.panel.root.hidden = true;
    this.list.show(message);
  }

  /** Goes to a map and shows it from outside until there is a run. */
  private enter(room: BuiltRoom): void {
    this.setPlaying(false);
    this.showing = null;
    this.list.hide();
    this.panel.root.hidden = false;
    if (room !== this.room) {
      this.room = room;
      this.board = null;
      this.orbit = null;
      this.panel.showMap(room.definition.title);
    }
    this.fly(room);
  }

  private fly(room: BuiltRoom): void {
    this.showing = null;
    this.stage.showGhost(null);
    if (this.orbit === null) {
      const open = openRoom(room);
      this.orbit = new Orbit(open);
      this.stage.setMap({ rooms: [open] });
    }
    this.requestFrame();
  }

  private async openRecord(room: BuiltRoom, isFresh = false): Promise<void> {
    const visit = ++this.visit;
    this.enter(room);
    if (this.source !== null) this.panel.show({ kind: 'busy', message: VIEWER_TEXT.looking });
    const answer = await askForBoard(this.source, room, this.hashOf(room), isFresh);
    if (visit !== this.visit) return;
    if (!answer.ok) {
      this.panel.show({ kind: 'flight', message: NO_BOARD_TEXT[answer.reason], canRetry: answer.reason === 'offline' });
      return;
    }
    this.takeBoard(answer.board, answer.record);
    if (answer.record === null) this.panel.show({ kind: 'flight', message: VIEWER_TEXT.nobody, canRetry: false });
    else await this.openRanked(answer.record);
  }

  private takeBoard(board: Board, record: Ranked | null): void {
    this.board = board;
    this.panel.showRuns(record !== null);
  }

  private async openRanked(ranked: Ranked): Promise<void> {
    const { source, room } = this;
    const hash = room === null ? undefined : this.hashOf(room);
    if (source === null || room === null || hash === undefined) return;
    const visit = ++this.visit;
    this.enter(room);
    this.panel.show({ kind: 'busy', message: VIEWER_TEXT.getting });
    const loaded = await loadRanked(source, room, hash, ranked);
    if (visit !== this.visit) return;
    if (loaded === null) this.panel.show({ kind: 'flight', message: VIEWER_TEXT.noRun, canRetry: true });
    else this.prepare(room, loaded, ranked);
  }

  /** Reads a run from an address, finds its map and plays it. Says why when it can not. */
  private async openShared(text: string): Promise<void> {
    const visit = ++this.visit;
    try {
      const replay = await decodeReplay(text);
      if (visit !== this.visit) return;
      const { header } = replay;
      const room = this.rooms.find((candidate) => this.hashOf(candidate) === header.hash);
      if (room === undefined) {
        const known = this.rooms.find(({ definition }) => definition.id === header.map);
        const reason = header.physics === PHYSICS_VERSION ? 'other-map' : 'other-physics';
        this.failShared(known === undefined ? unknownMap(header.map) : REPLAY_MESSAGES[reason]);
        return;
      }
      checkBelongs(replay, header.hash);
      this.enter(room);
      this.prepare(room, { replay, text, isRight: () => true }, null);
      void this.findOthers(room);
    } catch (error) {
      if (visit === this.visit) this.failShared(error instanceof ReplayError ? error.message : REPLAY_MESSAGES.broken);
    }
  }

  /** With one map its record is shown instead. */
  private failShared(message: string): void {
    const [only, another] = this.rooms;
    if (only === undefined || another !== undefined) {
      this.openList(message);
      return;
    }
    void this.openRecord(only);
    this.panel.say(message);
  }

  /** The board of the map, for the button that leads to its runs. A run plays meanwhile. */
  private async findOthers(room: BuiltRoom): Promise<void> {
    const answer = await askForBoard(this.source, room, this.hashOf(room));
    if (answer.ok && room === this.room && !this.isDisposed) this.takeBoard(answer.board, answer.record);
  }

  private prepare(room: BuiltRoom, loaded: LoadedRun, ranked: Ranked | null): void {
    const track = new RunTrack(room, loaded.replay, { onReset: () => this.follow.reset() });
    this.showing = { track, loaded, ranked };
    this.panel.show({ kind: 'busy', message: VIEWER_TEXT.preparing });
    this.requestFrame();
  }

  /** The run was played to its end once and is ready to be watched. */
  private begin(showing: Showing): void {
    const { track, loaded, ranked } = showing;
    const { result, room } = track;
    if (result === null) return;
    if (!loaded.isRight(track)) {
      this.fly(room);
      this.panel.show({ kind: 'flight', message: VIEWER_TEXT.noRun, canRetry: true });
      return;
    }
    this.orbit = null;
    this.stage.setMap({ rooms: [room] });
    this.follow.reset();
    const tickRate = loaded.replay.header.tickRate;
    const name = ranked === null ? VIEWER_TEXT.shared : `${ranked.place}. ${ranked.entry.user.login}`;
    this.panel.show({ kind: 'run', name, time: result.finished ? timeOf(result.ticks, tickRate) : '', track });
    if (!result.finished) this.panel.say(VIEWER_TEXT.notFinished);
    this.setPlaying(!document.hidden);
  }

  private openRuns(): void {
    const { board, room, showing } = this;
    if (board === null || room === null) return;
    const { definition } = room;
    this.sheet.open({ board, tickRate: tickRateOf(definition), hasCheckpoints: definition.checkpoints === true, current: showing?.ranked ?? null });
  }

  private hashOf({ definition }: BuiltRoom): string | undefined {
    return this.hashes.get(definition.id);
  }

  // -- Playing ---------------------------------------------------------------

  private setPlaying(isPlaying: boolean): void {
    this.isPlaying = isPlaying;
    this.loop.reset();
    this.panel.showPlaying(isPlaying);
    this.guard.set(isPlaying);
    this.requestFrame();
  }

  private togglePlaying(): void {
    if (this.showing?.track.isOver === true) this.restart();
    else this.setPlaying(!this.isPlaying);
  }

  private restart(): void {
    if (this.showing === null) return;
    this.seek(this.showing.track.from);
    this.setPlaying(true);
  }

  private seek(tick: number): void {
    const track = this.showing?.track;
    if (track === undefined || track.result === null) return;
    track.seek(tick);
    this.follow.reset();
    this.loop.reset();
    this.requestFrame();
  }

  private setSpeed(speed: Speed): void {
    this.speed = speed;
    this.panel.showSpeed(speed);
  }

  private switchCamera(): void {
    this.isBehind = !this.isBehind;
    this.follow.reset();
    this.panel.showCamera(this.isBehind);
    this.requestFrame();
  }

  // -- Links -----------------------------------------------------------------

  /** Hands the link to the phone, or else to the clipboard. */
  private async share(withRun: boolean): Promise<void> {
    const { room, showing } = this;
    if (room === null) return;
    const url = linkTo(location.origin + location.pathname + location.search, room.definition.id, withRun ? (showing?.loaded.text ?? null) : null, LONGEST_LINK);
    if ('share' in navigator) {
      try {
        await navigator.share({ title: room.definition.title, url });
        return;
      } catch (error) {
        // They changed their mind.
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    const isCopied = await navigator.clipboard.writeText(url).then(() => true, () => false);
    if (!this.isDisposed) this.panel.say(isCopied ? VIEWER_TEXT.copied : VIEWER_TEXT.notCopied);
  }

  // -- Events ----------------------------------------------------------------

  private listen(): void {
    const { signal } = this.listeners;
    window.addEventListener('resize', () => {
      this.fitStage();
      this.requestFrame();
    }, { signal });
    window.addEventListener('hashchange', () => this.openAddress(location.hash), { signal });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.setPlaying(false);
      else this.requestFrame();
    }, { signal });
    // Safari zooms with two fingers whatever the page says in its styles.
    document.addEventListener('gesturestart', (event) => event.preventDefault(), { signal });
    this.canvas.addEventListener('pointermove', (event) => {
      if (event.buttons === 0 || this.orbit === null || this.showing !== null) return;
      this.orbit.turn((event.movementX / Math.max(1, window.innerWidth)) * ORBIT.drag);
      this.requestFrame();
    }, { signal });
    this.canvas.addEventListener('webglcontextrestored', () => this.requestFrame(), { signal });
  }

  private fitStage(): void {
    this.stage.resize(window.innerWidth, window.innerHeight, Math.min(window.devicePixelRatio, PHONE_PIXEL_RATIO));
  }

  // -- Frames ----------------------------------------------------------------

  /** One frame, and more only while something moves. A picture that stands still costs nothing. */
  private requestFrame(): void {
    if (this.frameRequest !== 0 || this.isDisposed || document.hidden) return;
    this.frameRequest = requestAnimationFrame(this.frame);
  }

  private readonly frame = (now: number): void => {
    this.frameRequest = 0;
    const elapsed = Math.max(0, now - this.lastFrame) / 1000;
    this.lastFrame = now;
    if (this.room === null) return;
    const { showing } = this;
    if (showing !== null && showing.track.result === null) this.prepareMore(showing);
    if (this.showing !== null && this.showing.track.result !== null) this.drawRun(this.showing.track, elapsed, now / 1000);
    else this.drawFlight(elapsed, now / 1000);
  };

  private prepareMore(showing: Showing): void {
    const { track } = showing;
    const until = performance.now() + PREPARE_MS;
    while (performance.now() < until) {
      if (!track.prepare(PREPARE_TICKS)) continue;
      this.begin(showing);
      return;
    }
    this.panel.showProgress(track.readiness);
  }

  private drawFlight(elapsed: number, seconds: number): void {
    const { orbit } = this;
    if (orbit === null) return;
    const isStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // The first frame after a rest is late, and would be a leap.
    if (!isStill) orbit.turn(Math.min(elapsed, ORBIT.longestFrame) * ORBIT.speed);
    this.stage.render(orbit.view(this.aspect), seconds);
    if (!isStill || this.showing !== null) this.requestFrame();
  }

  private drawRun(track: RunTrack, elapsed: number, seconds: number): void {
    const between = this.isPlaying ? this.loop.advance(elapsed * this.speed, perSecond(track.replay.header.tickRate), () => track.step()) : 1;
    const alpha = track.isOver ? 1 : between;
    const { sandbox } = track;
    sandbox.settings.fov = fovFor(this.aspect);
    this.view ??= startView(sandbox);
    aimView(this.view, sandbox, alpha);
    Object.assign(this.view, track.viewAt(alpha));
    this.placeCamera(this.view, track, alpha, elapsed * this.speed);
    this.stage.render(this.view, seconds);
    this.panel.update(sandbox, track.tick);
    if (!this.isPlaying) return;
    if (track.isOver) this.setPlaying(false);
    else this.requestFrame();
  }

  private placeCamera(view: View, { sandbox: { player } }: RunTrack, alpha: number, elapsed: number): void {
    if (!this.isBehind) {
      this.stage.showGhost(null);
      return;
    }
    const { spot } = this;
    const { prevPos, currPos, mins, maxs } = player;
    spot.x = prevPos.x + (currPos.x - prevPos.x) * alpha;
    spot.y = prevPos.y + (currPos.y - prevPos.y) * alpha;
    spot.z = prevPos.z + (currPos.z - prevPos.z) * alpha;
    spot.height = maxs.y - mins.y;
    // The world of the player, which has the platforms in it.
    this.follow.place(view, spot, player.world, elapsed);
    this.stage.showGhost(spot);
  }

  private get aspect(): number {
    return window.innerWidth / Math.max(1, window.innerHeight);
  }
}
