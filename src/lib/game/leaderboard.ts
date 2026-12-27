import type { Board, BoardEntry, ListId, RunFile } from '../../board/board-file';
import { BOARD_LIMITS } from '../../board/board-file.config';
import type { BoardSource } from '../../board/board-source';
import { BoardPanel } from '../../components/board-panel/board-panel.component';
import { BOARD_TEXT, QUIET_TEXT } from '../../components/board-panel/board-panel.config';
import type { BuiltRoom } from '../map/map.types';
import { NO_RUNS, readRun } from './run-shelf';
import type { KeptRun, Runs } from './run-shelf';

export interface LeaderboardHost {
  /** Says something in the menu. */
  readonly say: (message: string) => void;
  readonly watch: (run: KeptRun) => void;
  /** Another run is raced now, or none. */
  readonly onRival: () => void;
  readonly tickRate: () => 64 | 128;
  /** Puts text into the clipboard. Rejects when the browser does not allow it. */
  readonly copy: (text: string) => Promise<void>;
  readonly open: (address: string) => void;
}

interface Rival {
  readonly hash: string;
  readonly list: ListId;
  readonly person: number;
  readonly run: KeptRun;
}

/** Does playing it give the run that the file is about? */
function isAsSaid({ replay: { header }, result }: KeptRun, { tickRate, ticks, falls, teleports }: RunFile): boolean {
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
  private list: ListId = '128';
  private own: Runs = NO_RUNS;
  private rival: Rival | null = null;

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
      onSubmit: (run) => void this.submit(run),
    });
  }

  /** The run that is raced in this map. */
  rivalIn(hash: string | undefined): KeptRun | null {
    return this.rival !== null && this.rival.hash === hash ? this.rival.run : null;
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
      // Those of the map before this one must not be sent to the board of this one.
      this.own = NO_RUNS;
      this.list = `${this.host.tickRate()}`;
    }
    if (wanted === null) {
      this.panel.show({ kind: 'hidden' });
      return;
    }
    if (isOther) this.panel.show({ kind: 'quiet', message: BOARD_TEXT.loading });
    const found = await this.source.board(wanted);
    if (this.hash !== wanted) return;
    if (found.ok) {
      if (found.value === this.board) return;
      this.board = found.value;
      this.draw();
      // One that is on the page already stays, also when nobody answers any more.
    } else if (this.board === null) this.panel.show({ kind: 'quiet', message: QUIET_TEXT[found.reason] });
  }

  /** The runs of the player in this map, for sending them. */
  showOwn(own: Runs): void {
    this.own = own;
    this.draw();
  }

  private draw(): void {
    const { board, room, rival, own } = this;
    if (board === null || room === null) return;
    this.panel.show({
      kind: 'board',
      board,
      hasCheckpoints: room.definition.checkpoints === true,
      list: this.list,
      rival: rival !== null && rival.hash === board.hash ? rival : null,
      own,
    });
  }

  /** Gets a run and plays it. Null when that does not give what the file says. */
  private async fetchRun(list: ListId, { user }: BoardEntry): Promise<KeptRun | null> {
    const { source, room, hash } = this;
    if (source === null || room === null || hash === null) return null;
    const found = await source.run(hash, list, user.id);
    const run = found.ok ? await readRun(room, hash, found.value.data).catch(() => null) : null;
    if (this.hash !== hash) return null;
    if (found.ok && run !== null && isAsSaid(run, found.value)) return run;
    this.host.say(BOARD_TEXT.noRun);
    return null;
  }

  private async watch(list: ListId, entry: BoardEntry): Promise<void> {
    const run = await this.fetchRun(list, entry);
    if (run !== null) this.host.watch(run);
  }

  private async race(list: ListId, entry: BoardEntry): Promise<void> {
    const { user: { id, login } } = entry;
    if (this.rival !== null && this.rival.hash === this.hash && this.rival.list === list && this.rival.person === id) {
      this.rival = null;
      this.host.say('');
    } else {
      const run = await this.fetchRun(list, entry);
      if (run === null || this.hash === null) return;
      this.rival = { hash: this.hash, list, person: id, run };
      this.host.say(BOARD_TEXT.racing(login));
    }
    this.host.onRival();
    this.draw();
  }

  /** The run goes through the clipboard: it is too long for an address. */
  private async submit({ text }: KeptRun): Promise<void> {
    const { source, board } = this;
    if (source === null || board === null) return;
    if (text.length > BOARD_LIMITS.run) {
      this.host.say(BOARD_TEXT.tooLong);
      return;
    }
    try {
      await this.host.copy(text);
    } catch {
      this.host.say(BOARD_TEXT.copyFailed);
      return;
    }
    const address = source.formAddress(board.map);
    this.host.say(BOARD_TEXT.copied);
    this.panel.offerForm(address);
    this.host.open(address);
  }
}
