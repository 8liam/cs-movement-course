import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { CheckAnswer, CheckOptions, CheckRequest, Checker } from '../../check/check.types';
import { emptyMap } from '../map-file/empty-map';
import { layMap } from '../map-file/lay-map';
import { mapHash } from '../map-file/map-hash';
import type { MapFile } from '../map-file/map-file.types';
import { FIXTURE_TEXTS, mustRead } from '../testing/map-files';
import { laidRoom } from './laid-room';
import { MapEditor } from './map-editor';
import { WARNING_TIMES } from './map-warnings.config';
import { PersonCheck, threadsFor } from './person-check';
import { PATIENCE, PERSON_CHECK_TEXT } from './person-check.config';
import type { CheckSurroundings, FinishedRun } from './person-check.types';

const MAP = emptyMap('bhop');
const OPEN: CheckAnswer = { kind: 'open', hash: '', stuck: [{ stage: 0, from: [0, 0, 0], to: [0, 0, -300] }], seconds: 60 };
const PROVEN: CheckAnswer = { kind: 'proven', hash: '', proof: { replay: 'bot', ticks: 256 }, measures: [] };
const MEASURED: CheckAnswer = { ...PROVEN, measures: [{ stage: 0, hardness: 'easy', worked: 43, tries: 50 }] };

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

function moved(map: MapFile): MapFile {
  return { ...map, spawn: { ...map.spawn, yaw: map.spawn.yaw + 90 } };
}

/** A check whose engine gives these answers, one after the other. */
function setUp({ answers = [], runs = new Map(), around = {} }: {
  readonly answers?: readonly CheckAnswer[];
  readonly runs?: ReadonlyMap<string, FinishedRun>;
  readonly around?: Partial<CheckSurroundings>;
} = {}) {
  const editor = new MapEditor(MAP);
  const left = [...answers];
  const checker = vi.fn<Checker>(async () => {
    const answer = left.shift();
    if (answer === undefined) throw new Error('No more answers.');
    return answer;
  });
  const surroundings: CheckSurroundings = {
    loadChecker: async () => checker,
    runs: { load: async (_, hash) => runs.get(hash) ?? null },
    memory: new Map(),
    threads: 4,
    tickRate: () => 128,
    ...around,
  };
  return { editor, checker, surroundings, check: new PersonCheck(editor, surroundings) };
}

/** An engine that goes on until it is told what to say. */
function slowEngine() {
  const calls: { readonly request: CheckRequest; readonly options: CheckOptions; readonly answer: (answer: CheckAnswer) => void }[] = [];
  const checker: Checker = (request, options = {}) => new Promise((answer, fail) => {
    calls.push({ request, options, answer });
    options.signal?.addEventListener('abort', () => fail(new DOMException('Stopped.', 'AbortError')));
  });
  return { calls, around: { loadChecker: async () => checker } };
}

const rest = (): Promise<unknown> => vi.advanceTimersByTimeAsync(WARNING_TIMES.most);

it('names a map by the hash that the game gives it', () => {
  for (const text of FIXTURE_TEXTS.values()) {
    const map = mustRead(text);
    expect(mapHash(laidRoom(map))).toBe(mapHash(layMap(map)));
  }
});

it('leaves threads for the page and for others', () => {
  expect([1, 2, 4, 8, 32].map(threadsFor)).toEqual([1, 1, 2, 6, 6]);
});

it('knows nothing at first, and keeps the run of the bot', async () => {
  const { check, checker } = setUp({ answers: [PROVEN] });
  await rest();
  expect(check.view).toMatchObject({ bot: null, player: null, open: null, isOld: false, work: null, canSearch: true });
  await check.search();
  expect(checker.mock.calls[0]?.[0]).toEqual({ map: MAP, tickRate: 128, seed: 1, patience: PATIENCE.first, measures: false, threads: 4 });
  expect(check.view).toMatchObject({ bot: { text: 'bot', seconds: 2 }, work: null });
});

it('makes the answer old when the map changes, and gives it back with undo', async () => {
  const { check, editor } = setUp({ answers: [PROVEN] });
  await check.search();
  editor.change('Turn', (map) => ({ map: moved(map) }));
  await rest();
  expect(check.view).toMatchObject({ bot: null, isOld: true });
  editor.undo();
  await rest();
  expect(check.view).toMatchObject({ bot: { text: 'bot' }, isOld: false });
});

it('keeps the answer when only a name changes', async () => {
  const { check, editor } = setUp({ answers: [PROVEN] });
  await check.search();
  editor.change('Name', (map) => ({ map: { ...map, title: 'Another', signs: [{ id: 'sign', text: 'Hi', at: [0, 0, 0], on: 'floor' }] } }));
  await rest();
  expect(check.view).toMatchObject({ bot: { text: 'bot' }, isOld: false, map: { title: 'Another' } });
});

it('does not look at the map while something is dragged', async () => {
  const load = vi.fn(async () => null);
  const { editor } = setUp({ around: { runs: { load } } });
  await rest();
  expect(load).toHaveBeenCalledTimes(1);
  const drag = editor.startDrag('Turn');
  drag.update(moved);
  await rest();
  drag.update((map) => moved(moved(map)));
  await rest();
  expect(load).toHaveBeenCalledTimes(1);
  drag.end();
  await rest();
  expect(load).toHaveBeenCalledTimes(2);
});

it('searches longer and with another seed after it gave up', async () => {
  const { check, checker } = setUp({ answers: [OPEN, OPEN, PROVEN] });
  await check.search();
  expect(check.view).toMatchObject({ open: { seconds: 60 }, bot: null });
  await check.search();
  await check.search();
  expect(checker.mock.calls.map(([{ seed, patience }]) => [seed, patience])).toEqual([[1, 60], [2, 120], [3, 240]]);
  expect(check.view).toMatchObject({ open: null, bot: { text: 'bot' } });
});

it('stops at once and is ready for the next check', async () => {
  const { calls, around } = slowEngine();
  const { check } = setUp({ around });
  const search = check.search();
  await vi.advanceTimersByTimeAsync(0);
  void check.search();
  expect(calls).toHaveLength(1);
  calls[0]?.options.onProgress?.({ kind: 'searching', stage: 0, stages: 2, found: 1 });
  expect(check.view.work).toMatchObject({ kind: 'search', progress: { stage: 0 }, isOld: false });
  check.stop();
  expect(calls[0]?.options.signal?.aborted).toBe(true);
  await search;
  expect(check.view).toMatchObject({ work: null, problem: null, bot: null, open: null });

  // What comes too late is of the check before.
  const second = check.search();
  await vi.advanceTimersByTimeAsync(0);
  calls[0]?.options.onProgress?.({ kind: 'joining' });
  expect(check.view.work?.progress).toBeNull();
  calls[1]?.answer(PROVEN);
  await second;
  expect(check.view.bot).not.toBeNull();
});

it('goes on while the map changes, and keeps the answer for the map it was about', async () => {
  const { calls, around } = slowEngine();
  const { check, editor } = setUp({ around });
  const search = check.search();
  await vi.advanceTimersByTimeAsync(0);
  editor.change('Turn', (map) => ({ map: moved(map) }));
  await rest();
  expect(check.view.work?.isOld).toBe(true);
  calls[0]?.answer(PROVEN);
  await search;
  expect(check.view).toMatchObject({ bot: null, isOld: true });
  editor.undo();
  await rest();
  expect(check.view.bot).not.toBeNull();
});

it('ends the check when the map is left, and another editor still knows the answer', async () => {
  const { calls, around } = slowEngine();
  const { check, surroundings } = setUp({ around });
  await check.refresh();
  const search = check.search();
  await vi.advanceTimersByTimeAsync(0);
  calls[0]?.answer(PROVEN);
  await search;
  void check.measure();
  await vi.advanceTimersByTimeAsync(0);
  check.dispose();
  expect(calls[1]?.options.signal?.aborted).toBe(true);
  const again = new PersonCheck(new MapEditor(MAP), surroundings);
  await again.refresh();
  expect(again.view.bot).toMatchObject({ text: 'bot' });
});

it('measures along the run of a player and never takes that for one of the bot', async () => {
  const runs = new Map([[mapHash(layMap(MAP)), { text: 'player', seconds: 3 }]]);
  const { check, checker } = setUp({ runs, answers: [{ ...MEASURED, proof: { replay: 'player', ticks: 384 } }] });
  await check.measure();
  expect(checker.mock.calls[0]?.[0]).toMatchObject({ measures: true, run: 'player' });
  expect(check.view).toMatchObject({ player: { text: 'player' }, bot: null, measures: [{ hardness: 'easy', worked: 43, tries: 50 }] });
});

it('lets the bot find its own way again when no player finished', async () => {
  const { check, checker } = setUp({ answers: [PROVEN, MEASURED] });
  await check.search();
  await check.measure();
  expect(checker.mock.calls[1]?.[0]).toMatchObject({ measures: true, seed: checker.mock.calls[0]?.[0].seed });
  expect(checker.mock.calls[1]?.[0].run).toBeUndefined();
  expect(check.view.measures).toHaveLength(1);
});

it('sees a run that a player finished since the last look', async () => {
  const runs = new Map<string, FinishedRun>();
  const { check } = setUp({ runs });
  await check.refresh();
  expect(check.view.player).toBeNull();
  runs.set(mapHash(layMap(MAP)), { text: 'player', seconds: 3 });
  await check.refresh();
  expect(check.view.player).toEqual({ text: 'player', seconds: 3 });
});

it('says what went wrong, and why there is nothing to check', async () => {
  const { check } = setUp({ answers: [{ kind: 'refused', message: 'No finish.' }] });
  await check.search();
  expect(check.view.refused).toBe('No finish.');
  await check.search();
  expect(check.view).toMatchObject({ problem: PERSON_CHECK_TEXT.broke('No more answers.'), work: null });
  const offline = setUp({ around: { loadChecker: () => Promise.reject(new Error('404')) } });
  await offline.check.search();
  expect(offline.check.view.problem).toBe(PERSON_CHECK_TEXT.notLoaded);
});

it('starts nothing without an engine', async () => {
  const { check } = setUp({ around: { loadChecker: null } });
  await check.search();
  expect(check.view).toMatchObject({ canSearch: false, work: null });
});
