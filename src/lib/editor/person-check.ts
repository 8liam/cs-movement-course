import type { CheckAnswer, CheckProgress, CheckRequest, Proof } from '../../check/check.types';
import { mapHash } from '../map-file/map-hash';
import type { MapFile } from '../map-file/map-file.types';
import { mapTickRate } from '../map-file/lay-map';
import { perSecond } from '../room/tick-rate';
import { laidRoom } from './laid-room';
import type { MapEditor } from './map-editor';
import { FIRST_SEED, PATIENCE, PERSON_CHECK_TEXT, THREADS } from './person-check.config';
import type { CheckSurroundings, CheckView, FinishedRun, Known, WorkKind } from './person-check.types';
import { RestLook } from './rest-look';

const NOTHING: Known = { bot: null, open: null, refused: null, measures: null, tries: 0 };

/** One version of the map, with everything that depends on it. */
interface Looked {
  readonly map: MapFile;
  readonly hash: string;
  readonly player: FinishedRun | null;
}

interface Working {
  readonly kind: WorkKind;
  readonly stop: AbortController;
  readonly begun: number;
  readonly on: Looked | null;
  readonly progress: CheckProgress | null;
}

/** Leaves the page and others some of the processor. */
export function threadsFor(cores: number): number {
  return Math.max(THREADS.least, Math.min(THREADS.most, cores - THREADS.spare));
}

function toRun({ replay, ticks }: Proof, map: MapFile): FinishedRun {
  return { text: replay, seconds: ticks / perSecond(mapTickRate(map)) };
}

/**
 * Can the open map be finished, and who has shown it? Keeps what is known by the hash of the map, so undo
 * brings an old answer back, and runs one check at a time. Nothing in here ever stands in the way of the map.
 */
export class PersonCheck {
  private readonly editor: MapEditor;
  private readonly around: CheckSurroundings;
  private readonly look: RestLook;
  private readonly listeners = new Set<() => void>();
  /** A map never changes, so neither does its hash. */
  private readonly hashes = new WeakMap<MapFile, string>();
  private now: Looked | null = null;
  /** The last version that there was an answer for. */
  private answered: string | null = null;
  private working: Working | null = null;
  private problem: string | null = null;
  private isDisposed = false;

  constructor(editor: MapEditor, around: CheckSurroundings) {
    this.editor = editor;
    this.around = around;
    this.look = new RestLook(editor, (map) => void this.lookAt(map));
    this.look.plan();
  }

  /** Leaves the map: ends the check that goes on. */
  dispose(): void {
    this.isDisposed = true;
    this.listeners.clear();
    this.look.dispose();
    this.stop();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** About the map of a moment ago. Call `refresh` before relying on it. */
  get view(): CheckView {
    const { now, working, answered, problem } = this;
    const known = this.knownOf(now?.hash);
    return {
      ...known,
      map: now?.map ?? this.editor.map,
      canSearch: this.around.loadChecker !== null,
      player: now?.player ?? null,
      isOld: now !== null && answered !== null && answered !== now.hash,
      work: working === null ? null : {
        kind: working.kind,
        begun: working.begun,
        progress: working.progress,
        isOld: working.on !== null && working.on.hash !== now?.hash,
        map: working.on?.map ?? this.editor.map,
      },
      problem,
    };
  }

  /** Looks at the map now, and at what players did in it. */
  refresh(): Promise<void> {
    return this.lookAt(this.editor.map);
  }

  /** Looks for a way through the map. After a search that gave up, the next is longer and goes another way. */
  search(): Promise<void> {
    return this.begin('search');
  }

  /** Measures how hard the stages are, along the run of a player when there is one. */
  measure(): Promise<void> {
    return this.begin('measure');
  }

  stop(): void {
    const { working } = this;
    if (working === null) return;
    this.working = null;
    working.stop.abort();
    this.tell();
  }

  // -- Looking ----------------------------------------------------------------

  private async lookAt(map: MapFile): Promise<void> {
    const room = laidRoom(map);
    const hash = this.hashes.get(map) ?? mapHash(room);
    this.hashes.set(map, hash);
    const player = await this.around.runs.load(room, hash);
    // Another change is looked at by itself.
    if (this.isDisposed || map !== this.editor.map) return;
    if (this.now?.hash !== hash) this.problem = null;
    this.now = { map, hash, player };
    this.tell();
  }

  private knownOf(hash: string | undefined): Known {
    return (hash === undefined ? undefined : this.around.memory.get(hash)) ?? NOTHING;
  }

  private remember(hash: string, news: Partial<Known>): void {
    this.around.memory.set(hash, { ...this.knownOf(hash), ...news });
    this.answered = hash;
  }

  // -- Checking ---------------------------------------------------------------

  private async begin(kind: WorkKind): Promise<void> {
    const { loadChecker } = this.around;
    if (this.working !== null || loadChecker === null || this.isDisposed) return;
    const stop = new AbortController();
    const { signal } = stop;
    const begun = Date.now();
    this.working = { kind, stop, begun, on: null, progress: null };
    this.problem = null;
    this.tell();
    try {
      // What is checked is the map of this moment, also when it changed right before.
      await this.refresh();
      const on = this.now;
      if (signal.aborted || on === null) return;
      this.working = { kind, stop, begun, on, progress: null };
      this.tell();
      const checker = await loadChecker().catch(() => null);
      if (signal.aborted) return;
      if (checker === null) {
        this.problem = PERSON_CHECK_TEXT.notLoaded;
        return;
      }
      const request = this.requestFor(kind, on);
      const answer = await checker(request, { signal, onProgress: (progress) => this.follow(stop, progress) });
      if (!signal.aborted) this.take(kind, on, request, answer);
    } catch (error) {
      if (!signal.aborted) this.problem = PERSON_CHECK_TEXT.broke(error instanceof Error ? error.message : String(error));
    } finally {
      if (this.working?.stop === stop) {
        this.working = null;
        this.tell();
      }
    }
  }

  private requestFor(kind: WorkKind, { map, hash, player }: Looked): CheckRequest {
    const { threads } = this.around;
    const { tries } = this.knownOf(hash);
    return {
      map,
      seed: FIRST_SEED + tries,
      patience: Math.min(PATIENCE.most, PATIENCE.first * 2 ** tries),
      measures: kind === 'measure',
      threads,
      // The search finds the way of the bot again in the time it took before, and then it can go on from what it learned.
      ...(kind === 'measure' && player !== null ? { run: player.text } : {}),
    };
  }

  private follow(stop: AbortController, progress: CheckProgress): void {
    if (this.working?.stop !== stop) return;
    this.working = { ...this.working, progress };
    this.tell();
  }

  private take(kind: WorkKind, { hash }: Looked, { map, run }: CheckRequest, answer: CheckAnswer): void {
    if (answer.kind === 'refused') this.remember(hash, { refused: answer.message });
    else if (kind === 'measure') {
      if (answer.kind === 'proven' && answer.measures.length > 0) {
        // A run that was handed in comes back as the proof, and that says nothing about what the bot can do.
        this.remember(hash, { measures: answer.measures, ...(run === undefined ? { bot: toRun(answer.proof, map) } : {}) });
      } else this.problem = PERSON_CHECK_TEXT.notMeasured;
    } else if (answer.kind === 'proven') this.remember(hash, { bot: toRun(answer.proof, map), open: null });
    else this.remember(hash, { open: { stuck: answer.stuck, seconds: answer.seconds }, tries: this.knownOf(hash).tries + 1 });
  }

  private tell(): void {
    const { now } = this;
    const { bot, open } = this.knownOf(now?.hash);
    if (now !== null && (now.player !== null || bot !== null || open !== null)) this.answered = now.hash;
    for (const listener of this.listeners) listener();
  }
}
