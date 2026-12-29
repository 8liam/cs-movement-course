import type { Board, BoardEntry, ListId, RunFile } from '../../board/board-file';
import { listIdOf } from '../../board/board-file';
import { BOARD_LIMITS } from '../../board/board-file.config';
import { readName } from '../../board/board-map';
import type { BoardSource } from '../../board/board-source';
import { BoardPanel } from '../../components/board-panel/board-panel.component';
import { BOARD_TEXT, QUIET_TEXT } from '../../components/board-panel/board-panel.config';
import type { SentRun } from '../../components/board-panel/board-panel.types';
import type { BuiltRoom } from '../map/map.types';
import { playInSlices } from '../replay/play-in-slices';
import { decodeReplay } from '../replay/replay-codec';
import type { PlayResult } from '../replay/replay.types';
import { isSameRun } from '../replay/same-run';
import { tickRateOf } from '../room/tick-rate';
import { SENT_POLL_MS, SENT_WAIT_MS } from './leaderboard.config';
import { placingOf } from './placing';
import type { Placing } from './placing';
import { kindOf, readRun } from './run-shelf';
import type { KeptRun } from './run-shelf';
import type { RunKind } from './run-shelf.config';

export interface LeaderboardHost {
  /** Says something in the menu. */
  readonly say: (message: string) => void;
  readonly watch: (run: KeptRun) => void;
  /** Another run is raced now, or none. */
  readonly onRival: () => void;
  /** There is a board now, or another one. */
  readonly onBoard: () => void;
  /** Something changed about which runs can be sent. */
  readonly onDraw: () => void;
  /** A run that the player sent is on the board, and so it is known who they are there. The menu says so by itself. */
  readonly onArrived: (place: number | null, person: number) => void;
  /** The number of the player on GitHub, or null as long as nothing is known. */
  readonly person: () => number | null;
  /** Puts text into the clipboard. Rejects when the browser does not allow it. */
  readonly copy: (text: string) => Promise<void>;
  readonly copyLink: (run: KeptRun) => void;
  readonly open: (address: string) => void;
}

interface Rival {
  readonly hash: string;
  readonly list: RunKind;
  readonly person: number;
  readonly login: string;
  readonly run: KeptRun;
}

/** A run that was sent, and the map it belongs to. */
interface Sent extends SentRun {
  readonly room: BuiltRoom;
  readonly hash: string;
  readonly since: number;
}

/** Does playing it give the run that the file is about? */
export function isAsSaid(
  { replay: { header }, result }: { readonly replay: KeptRun['replay']; readonly result: Pick<KeptRun['result'], 'finished' | 'ticks' | 'falls' | 'teleports'> },
  { tickRate, ticks, falls, teleports }: RunFile,
): boolean {
  return (
    result.finished &&
    header.movement === undefined &&
    header.tickRate === tickRate &&
    result.ticks === ticks &&
    result.falls === falls &&
    result.teleports === teleports
  );
}

/** The board of the map the player is in. Without a source there is none, and nobody is asked for one. */
export class Leaderboard {
  readonly panel: BoardPanel;
  private readonly source: BoardSource | null;
  private readonly host: LeaderboardHost;
  /** The map that is looked at. Answers for another one come too late. */
  private room: BuiltRoom | null = null;
  private hash: string | null = null;
  private board: Board | null = null;
  private list: RunKind = 'pro';
  private rival: Rival | null = null;
  /** The last run that was sent to each list. */
  private readonly sent = new Map<string, Sent>();
  private isDisposed = false;
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor(source: BoardSource | null, host: LeaderboardHost) {
    this.source = source;
    this.host = host;
    this.panel = new BoardPanel({
      onList: (list) => {
        this.list = list;
        this.draw();
      },
      onWatch: (list, entry) => void this.watch(list, entry),
      onRace: (list, entry) => void this.race(list, entry),
      onCopy: (run) => void this.copy(run),
      onCopyLink: host.copyLink,
    });
  }

  dispose(): void {
    this.isDisposed = true;
    clearInterval(this.timer);
    this.timer = undefined;
    this.sent.clear();
  }

  /** The run that is raced in this map. */
  rivalIn(hash: string | undefined): Pick<Rival, 'login' | 'run'> | null {
    return this.rival !== null && this.rival.hash === hash ? this.rival : null;
  }

  /** The first one on a list of this map. Null as long as there is no board. */
  leaderIn(hash: string, kind: RunKind): BoardEntry | null {
    const { board, room } = this;
    if (board === null || room === null || board.hash !== hash) return null;
    return board.lists[listIdOf(tickRateOf(room.definition), kind)].runs[0] ?? null;
  }

  /** Plays a run of the board beside the game and says nothing when it does not work. Null then, and when the player left. */
  async playBeside(kind: RunKind, { user }: BoardEntry): Promise<PlayResult | null> {
    const { source, room, hash } = this;
    if (source === null || room === null || hash === null) return null;
    const isWanted = (): boolean => this.hash === hash && !this.isDisposed;
    const found = await source.run(hash, listIdOf(tickRateOf(room.definition), kind), user.id);
    if (!found.ok || !isWanted()) return null;
    try {
      const replay = await decodeReplay(found.value.data);
      const result = await playInSlices(room, replay, hash, { isWanted });
      return result !== null && isAsSaid({ replay, result }, found.value) ? result : null;
    } catch {
      return null;
    }
  }

  /** Where this run would stand in its list. Null while there is no board that takes runs. */
  placing({ result }: KeptRun): Placing | null {
    const { board, room } = this;
    if (board === null || room === null || !board.isOpen) return null;
    return placingOf(board.lists[listIdOf(tickRateOf(room.definition), kindOf(result))], result.ticks, this.host.person());
  }

  /** Call when a map is entered and when the menu opens. The source knows when it is time to ask again. */
  async enter(room: BuiltRoom, hash: string | undefined): Promise<void> {
    if (this.source === null) return;
    const wanted = room.definition.score === 'time' && hash !== undefined ? hash : null;
    const isOther = wanted !== this.hash;
    this.room = room;
    this.hash = wanted;
    if (isOther) {
      this.board = null;
      this.list = 'pro';
    }
    if (wanted === null) {
      this.panel.show({ kind: 'hidden' });
      return;
    }
    if (isOther) this.panel.show({ kind: 'quiet', message: BOARD_TEXT.loading });
    const found = await this.source.board(wanted);
    if (this.hash !== wanted) return;
    if (found.ok) this.take(found.value);
    // One that is on the page already stays, also when nobody answers any more.
    else if (this.board === null) this.panel.show({ kind: 'quiet', message: QUIET_TEXT[found.reason] });
  }

  /** The person whose map this is. Null as long as there is no board. */
  authorOf(hash: string | undefined): string | null {
    const { board } = this;
    return board === null || board.hash !== hash ? null : (readName(board.map)?.owner ?? null);
  }

  /**
   * Not for a closed board, nor for a run with settings that are not those of the map, one that was sent just now, or
   * one that is no faster than what the player has there.
   */
  canSubmit(run: KeptRun): boolean {
    const { board, room, sent } = this;
    if (board === null || room === null || !board.isOpen || !run.result.finished) return false;
    const { movement, hash } = run.replay.header;
    const list = kindOf(run.result);
    const there = board.lists[listIdOf(tickRateOf(room.definition), list)].runs.find(({ user }) => user.id === this.host.person())?.ticks ?? Infinity;
    return movement === undefined && hash === board.hash && run.text !== sent.get(`${hash} ${list}`)?.run.text && run.result.ticks < there;
  }

  /** Opens the form with the run in it. One that is too long for an address goes through the clipboard. */
  async submit(run: KeptRun): Promise<void> {
    const { source, board, room, hash } = this;
    if (source === null || board === null || room === null || hash === null) return;
    if (run.text.length > BOARD_LIMITS.run) {
      this.host.say(BOARD_TEXT.tooLong);
      return;
    }
    const { address, hasRun } = source.formFor(board.map, run.text);
    if (!hasRun && !(await this.copy(run))) return;
    if (this.isDisposed) return;
    const list = kindOf(run.result);
    this.sent.set(`${hash} ${list}`, { run, list, address, hasRun, state: 'waiting', room, hash, since: Date.now() });
    this.timer ??= setInterval(() => void this.askForSent(), SENT_POLL_MS);
    if (this.hash === hash) this.list = list;
    this.host.say('');
    this.draw();
    this.host.open(address);
  }

  /** A board of the map that is looked at. */
  private take(board: Board): void {
    if (board === this.board) return;
    // The same board again would only take the focus away from a button.
    const isNew = JSON.stringify(board) !== JSON.stringify(this.board);
    this.board = board;
    if (isNew) {
      this.draw();
      this.host.onBoard();
    }
    void this.findSent(board);
  }

  private draw(): void {
    const { board, room, rival, source, list } = this;
    if (board === null || room === null || source === null) return;
    this.panel.show({
      kind: 'board',
      board,
      tickRate: tickRateOf(room.definition),
      hasCheckpoints: room.definition.checkpoints === true,
      list,
      rival: rival !== null && rival.hash === board.hash ? rival : null,
      sent: this.sent.get(`${board.hash} ${list}`) ?? null,
      person: this.host.person(),
      answersAddress: source.answersAddress,
    });
    this.host.onDraw();
  }

  // -- Runs that were sent ----------------------------------------------------

  /** Asks for the boards that a run is on its way to. */
  private async askForSent(): Promise<void> {
    const waiting = [...this.sent].filter(([, { state }]) => state === 'waiting');
    if (waiting.length === 0) {
      clearInterval(this.timer);
      this.timer = undefined;
      return;
    }
    await Promise.all([...new Set(waiting.map(([, { hash }]) => hash))].map((hash) => this.askFor(hash)));
    for (const [key, sent] of waiting) {
      if (this.sent.get(key) !== sent || Date.now() - sent.since < SENT_WAIT_MS) continue;
      this.sent.set(key, { ...sent, state: 'late' });
      if (this.hash === sent.hash) this.draw();
    }
  }

  private async askFor(hash: string): Promise<void> {
    const found = await this.source?.board(hash, true);
    if (found?.ok !== true) return;
    if (hash === this.hash) this.take(found.value);
    else await this.findSent(found.value);
  }

  /** Looks for the runs of the player on a board that just came. Also for late ones: they may only be slow. */
  private async findSent(board: Board): Promise<void> {
    const missing = [...this.sent].filter(([, { hash, state }]) => hash === board.hash && typeof state === 'string');
    await Promise.all(
      missing.map(async ([key, sent]) => {
        const place = await this.placeOf(sent, board);
        // Another run may have been sent since, or the page of this one may be gone.
        if (place === null || this.isDisposed || this.sent.get(key)?.run !== sent.run || typeof this.sent.get(key)?.state !== 'string') return;
        this.sent.set(key, { ...sent, state: { person: place.person } });
        this.host.onArrived(place.place, place.person);
        if (this.hash === sent.hash) this.draw();
      }),
    );
  }

  /** The numbers of a run can be those of somebody else, so its keys are compared. */
  private async placeOf({ run, list, room, hash }: Sent, board: Board): Promise<{ readonly person: number; readonly place: number | null } | null> {
    const { ticks, falls, teleports } = run.result;
    const id = listIdOf(tickRateOf(room.definition), list);
    for (const [index, entry] of board.lists[id].runs.entries()) {
      if (entry.ticks !== ticks || entry.falls !== falls || entry.teleports !== teleports) continue;
      // There is hardly ever a second one.
      // oxlint-disable-next-line no-await-in-loop
      if (await this.isRunOf(entry.user.id, id, { run, room, hash })) return { person: entry.user.id, place: index + 1 };
    }
    // Behind the runs that a board shows there is only the file of the run, and it has the number of the person.
    const person = this.host.person();
    const isFar = board.lists[id].count > board.lists[id].runs.length;
    return isFar && person !== null && (await this.isRunOf(person, id, { run, room, hash })) ? { person, place: null } : null;
  }

  private async isRunOf(person: number, list: ListId, { run, room, hash }: Pick<Sent, 'run' | 'room' | 'hash'>): Promise<boolean> {
    const found = await this.source?.run(hash, list, person);
    const other = found?.ok === true ? await readRun(room, hash, found.value.data).catch(() => null) : null;
    return other !== null && isSameRun(other.replay, run.replay);
  }

  private async copy({ text }: KeptRun): Promise<boolean> {
    try {
      await this.host.copy(text);
      this.host.say(BOARD_TEXT.copied);
      return true;
    } catch {
      this.host.say(BOARD_TEXT.copyFailed);
      return false;
    }
  }

  // -- Runs of others ---------------------------------------------------------

  /** Gets a run and plays it. Null when that does not give what the file says. */
  private async fetchRun(list: RunKind, { user }: BoardEntry): Promise<KeptRun | null> {
    const { source, room, hash } = this;
    if (source === null || room === null || hash === null) return null;
    const found = await source.run(hash, listIdOf(tickRateOf(room.definition), list), user.id);
    const run = found.ok ? await readRun(room, hash, found.value.data).catch(() => null) : null;
    if (this.hash !== hash) return null;
    if (found.ok && run !== null && isAsSaid(run, found.value)) return run;
    this.host.say(BOARD_TEXT.noRun);
    return null;
  }

  private async watch(list: RunKind, entry: BoardEntry): Promise<void> {
    const run = await this.fetchRun(list, entry);
    if (run !== null) this.host.watch(run);
  }

  private async race(list: RunKind, entry: BoardEntry): Promise<void> {
    const { user: { id, login } } = entry;
    if (this.rival !== null && this.rival.hash === this.hash && this.rival.list === list && this.rival.person === id) {
      this.rival = null;
      this.host.say(BOARD_TEXT.notRacing(login));
    } else {
      const run = await this.fetchRun(list, entry);
      if (run === null || this.hash === null) return;
      this.rival = { hash: this.hash, list, person: id, login, run };
      this.host.say(BOARD_TEXT.racing(login));
    }
    this.host.onRival();
    this.draw();
  }
}
