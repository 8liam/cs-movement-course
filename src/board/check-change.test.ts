import { describe, expect, it } from 'vitest';
import { emptyMap } from '../lib/map-file/empty-map';
import { layMap } from '../lib/map-file/lay-map';
import { LIMITS } from '../lib/map-file/map-file.config';
import type { MapFile } from '../lib/map-file/map-file.types';
import { mapHash } from '../lib/map-file/map-hash';
import { writeMap } from '../lib/map-file/write-map';
import { platform } from '../lib/testing/mover-rooms';
import { changeSummary, changeText, checkChange } from './check-change';
import type { BoardState, FileChange } from './check-change';
import { makeBoard } from './make-board';

const HOPS = emptyMap('bhop');
const STEPS = emptyMap('kz');
const BOARDS = [makeBoard('mapper/hops', 1, mapHash(layMap(HOPS)), [])];
const AUTHOR = { id: 42, login: 'Mapper' };
const STATE: BoardState = { boards: BOARDS, broken: new Map(), owners: new Map([['mapper', 42]]), maps: new Map([[mapHash(layMap(HOPS)), ['mapper/hops']]]) };

function change(path: string, content: string | Uint8Array = writeMap(STEPS), more: Partial<FileChange> = {}): FileChange {
  const bytes = typeof content === 'string' ? new TextEncoder().encode(content) : content;
  return { path, kind: 'added', mode: '100644', size: bytes.length, read: () => Promise.resolve(bytes), ...more };
}

/** One more board can not be read, and the runs on it are from this map. */
function lost(name: string): BoardState {
  return { ...STATE, broken: new Map([['b'.repeat(64), [name]]]), owners: new Map([['mapper', 42], ['before', 42], ['other', 10]]) };
}

/** A map with so many platforms on the same way. */
function withLifts(count: number): FileChange {
  const lifts = Array.from({ length: count }, (_, index) => platform({ id: `lift-${index}`, travel: [0, 0, -900] }));
  return change('maps/mapper/lifts.json', writeMap({ ...STEPS, parts: [...STEPS.parts, ...lifts] }));
}

function steps(folder: string): FileChange[] {
  return [change(`maps/${folder}/steps.json`)];
}

function stairs(index: number): MapFile['parts'][number] {
  const y = -3000 - index * 80;
  return { id: `s${index}`, type: 'stairs', min: [12, y, 10], max: [140, y + 70, 240], rise: 'north', steps: 64 };
}

function neverRead(): Promise<Uint8Array> {
  return Promise.reject(new Error('It was read.'));
}

async function textOf(...changes: readonly FileChange[]): Promise<string> {
  return changeText(await checkChange(changes, AUTHOR, STATE));
}

describe('a pull request', () => {
  it('may bring maps, new ones and new versions', async () => {
    const report = await checkChange([change('maps/mapper/steps.json'), change('maps/mapper/hops.json', writeMap({ ...HOPS, killY: -500 }), { kind: 'changed' })], AUTHOR, STATE);
    expect(report.ok).toBe(true);
    expect(changeText(report)).toMatch(/ok {2}maps\/mapper\/steps\.json\n.*A new map[^]*ok {2}maps\/mapper\/hops\.json\n.*version 2 of the map.*empty board/);
    expect(await textOf(change('maps/mapper/hops.json', writeMap({ ...HOPS, title: 'Other' }), { kind: 'changed' }))).toContain('its version and its board stay');
  });

  it('says what a change does to the runs that are there', async () => {
    const entry = { user: { id: 1, login: 'a' }, ticks: 100, falls: 0, teleports: 0, issue: 1, day: '2026-12-28' };
    const [first] = BOARDS;
    if (first === undefined) throw new Error('There is no board.');
    const withRuns = { ...first, lists: { ...first.lists, '128': { count: 3, runs: [entry] } } };
    const moved = { ...HOPS, killY: -500 };
    const next = await checkChange([change('maps/mapper/hops.json', writeMap(moved), { kind: 'changed' })], AUTHOR, { ...STATE, boards: [withRuns] });
    expect(changeText(next)).toMatch(/version 2 of the map[^]*3 runs on the version from before no longer count/);

    const { mapVersion: _, ...old } = withRuns;
    const fromBefore = await checkChange([change('maps/mapper/hops.json', writeMap(moved), { kind: 'changed' })], AUTHOR, { ...STATE, boards: [old] });
    expect(changeText(fromBefore)).toContain('version 2 of the map');

    const second = makeBoard('mapper/hops', 2, mapHash(layMap(moved)), []);
    const both = { ...STATE, boards: [{ ...withRuns, isOpen: false }, second], maps: new Map([[second.hash, ['mapper/hops']]]) };
    const back = await checkChange([change('maps/mapper/hops.json', writeMap(HOPS), { kind: 'changed' })], AUTHOR, both);
    expect(changeText(back)).toMatch(/older version of the map\. Its board opens again, with 3 runs/);
    const third = await checkChange([change('maps/mapper/hops.json', writeMap({ ...HOPS, killY: -600 }), { kind: 'changed' })], AUTHOR, both);
    expect(changeText(third)).toContain('version 3 of the map');
    // The same under another name, of the map or of the folder.
    const moving = await checkChange([change('maps/mapper/steps.json', writeMap(HOPS))], AUTHOR, both);
    expect(changeText(moving)).toMatch(/Its board opens again, with 3 runs/);
    const renamed = { ...both, owners: new Map([['mapper', 42], ['new-name', 42]]), boards: both.boards.map((board) => (board.isOpen ? { ...board, map: 'new-name/hops' } : board)) };
    const later = await checkChange([change('maps/new-name/hops.json', writeMap(HOPS), { kind: 'changed' })], { id: 42, login: 'new-name' }, renamed);
    expect(changeText(later)).toMatch(/Its board opens again, with 3 runs/);
  });

  it('can not bring a map whose board can not be read', async () => {
    const hash = mapHash(layMap(STEPS));
    const report = await checkChange([change('maps/mapper/steps.json')], AUTHOR, { ...STATE, broken: new Map([[hash, []]]) });
    expect(report.ok).toBe(false);
    expect(changeText(report)).toContain('nobody can say whose it is');
  });

  it('waits while another board with runs of the same person can not be read', async () => {
    for (const name of ['mapper/hops', 'mapper/other', 'before/hops']) {
      expect(changeText(await checkChange([change('maps/mapper/steps.json')], AUTHOR, lost(name)))).toContain('Another board of this account can not be read');
    }
    expect(await checkChange([change('maps/mapper/steps.json')], AUTHOR, lost('other/hops'))).toMatchObject({ ok: true });
    // One that has a board needs no number.
    expect(await checkChange([change('maps/mapper/hops.json', writeMap(HOPS), { kind: 'changed' })], AUTHOR, lost('mapper/hops'))).toMatchObject({ ok: true });
  });

  it('counts on when a map comes back that was taken away', async () => {
    const [first] = BOARDS;
    if (first === undefined) throw new Error('There is no board.');
    const gone = { ...STATE, boards: [{ ...first, isOpen: false }], maps: new Map() };
    expect(changeText(await checkChange([change('maps/mapper/hops.json')], AUTHOR, gone))).toContain('version 2 of the map');
  });

  it('counts no board that goes to a copy of the map', async () => {
    const both = { ...STATE, maps: new Map([[mapHash(layMap(HOPS)), ['mapper/copy', 'mapper/hops']]]) };
    expect(changeText(await checkChange([change('maps/mapper/hops.json', writeMap(STEPS), { kind: 'changed' })], AUTHOR, both))).toContain('version 1 of the map');
  });

  it('turns a stranger away while there are boards under a name that nobody is written down for', async () => {
    const closed = BOARDS.map((board) => ({ ...board, isOpen: false }));
    const report = await checkChange([change('maps/mapper/steps.json')], { id: 77, login: 'mapper' }, { ...STATE, boards: closed, maps: new Map(), owners: new Map() });
    expect(changeText(report)).toContain('Nobody has written down yet');
  });

  it('counts no old board that has neither a number nor a run', async () => {
    const [first] = BOARDS;
    if (first === undefined) throw new Error('There is no board.');
    const { mapVersion: _, ...old } = first;
    const next = await checkChange([change('maps/mapper/hops.json', writeMap({ ...HOPS, killY: -500 }), { kind: 'changed' })], AUTHOR, { ...STATE, boards: [old] });
    expect(changeText(next)).toContain('version 1 of the map');
  });

  it.each([
    '.github/workflows/runs.yml', 'README.md', 'boards/x.json', 'scripts/judge-run.ts', 'maps/mapper/deep/er.json', 'maps/mapper/x.txt', 'maps/mapper/X.json',
    'maps/mapper/hub.json', 'maps/mapper/con.json', 'maps/mapper/.json', 'maps/mapper/../x.json', 'maps/mapper/../other/x.json', '../maps/mapper/x.json',
    '/maps/mapper/x.json', 'Maps/mapper/x.json', 'maps/mapper/a b.json', 'maps/mapper/$(id).json', 'maps/mapper/-rf.json\n', 'maps/mapper//x.json', 'maps//x.json',
    'maps', 'maps/mapper', 'maps/x.json', 'maps/mapper.json', 'maps/Mapper/x.json', 'maps/MAPPER/x.json', 'maps/mapper /x.json', 'maps/other/x.json', 'maps/mappe/x.json',
  ])('may not touch %j', async (path) => {
    const good = change('maps/mapper/steps.json');
    expect(await checkChange([good, change(path)], AUTHOR, STATE)).toMatchObject({ ok: false });
  });

  it('says where the maps of its author go', async () => {
    expect(await textOf(change('maps/steps.json'))).toContain('maps/mapper/my-map.json');
    expect(await textOf(change('maps/other/steps.json'))).toMatch(/folder of somebody else.*maps\/mapper\//);
  });

  it('may bring a map with a name that somebody else has too', async () => {
    const taken = [makeBoard('other/steps', 1, 'a'.repeat(64), [])];
    expect(await checkChange([change('maps/mapper/steps.json')], { id: 42, login: 'mapper' }, { ...STATE, boards: taken })).toMatchObject({ ok: true });
  });

  it.each(['some-app[bot]', '..', '', 'a/b', 'nul', 'a'.repeat(61)])('can not come from %j', async (login) => {
    const report = await checkChange([change(`maps/${login}/steps.json`)], { id: 42, login }, STATE);
    expect(report.ok).toBe(false);
    expect(changeText(report)).toContain('can not be the name of a folder');
  });

  describe('goes by the account and not only by its name', () => {
    it('takes the first map of somebody new', async () => {
      expect(await checkChange(steps('new-one'), { id: 7, login: 'New-One' }, STATE)).toMatchObject({ ok: true });
    });

    it('turns away a stranger who took a name that was given up', async () => {
      const report = await checkChange(steps('mapper'), { id: 7, login: 'Mapper' }, STATE);
      expect(report.ok).toBe(false);
      expect(changeText(report)).toContain('belongs to another account');
    });

    it('turns away the owner under a new name until the folder has it too', async () => {
      const author = { id: 42, login: 'New-Name' };
      const early = await checkChange(steps('new-name'), author, STATE);
      expect(changeText(early)).toMatch(/Your maps are in maps\/mapper\/.*rename that folder to new-name/);
      expect(await checkChange(steps('new-name'), author, { ...STATE, owners: new Map([...STATE.owners, ['new-name', 42]]) })).toMatchObject({ ok: true });
    });

    it('turns everybody away from maps that nobody is written down for', async () => {
      const report = await checkChange(steps('mapper'), AUTHOR, { ...STATE, owners: new Map() });
      expect(report.ok).toBe(false);
      expect(changeText(report)).toContain('Nobody has written down');
    });
  });

  it('may not bring links, programs or empty requests, and take nothing away', async () => {
    expect(await textOf(change('maps/mapper/a.json', '/etc/passwd', { mode: '120000' }))).toContain('not a plain file');
    expect(await textOf(change('maps/mapper/a.json', undefined, { mode: '100755' }))).toContain('not a plain file');
    expect(await textOf(change('maps/mapper/a.json', '', { mode: '160000' }))).toContain('not a plain file');
    expect(await textOf(change('maps/mapper/hops.json', '', { kind: 'other' }))).toContain('takes a map away');
    expect(await textOf()).toContain('changes nothing');
    expect(await textOf(...Array.from({ length: 21 }, (_, index) => change(`maps/mapper/a${index}.json`)))).toContain('21 files');
  });

  it('says what is wrong with a map', async () => {
    expect(await textOf(change('maps/mapper/a.json', writeMap(STEPS).replace('"block"', '"blok"')))).toContain('blok');
    expect(await textOf(change('maps/mapper/a.json', Uint8Array.of(0xff, 0xfe)))).toContain('UTF-8');
    expect(await textOf(change('maps/mapper/a.json', writeMap({ ...STEPS, zones: [] })))).toContain('needs a start and a finish');
    expect(await textOf(change('maps/mapper/a.json', writeMap(HOPS)))).toContain('the same map as mapper/hops');
    expect(await textOf(change('maps/mapper/a.json'), change('maps/mapper/b.json'))).toContain('the same map as mapper/a');
  });

  it('goes by the maps that are there, also when their boards are not made yet', async () => {
    const early = { ...STATE, boards: [] };
    expect(changeText(await checkChange([change('maps/mapper/copy.json', writeMap(HOPS))], AUTHOR, early))).toContain('the same map as mapper/hops');
  });

  it('does not give the closed board of somebody else to a copy of their old map', async () => {
    const closed = { ...STATE, boards: BOARDS.map((board) => ({ ...board, isOpen: false })), maps: new Map() };
    const thief = await checkChange([change('maps/thief/hops.json', writeMap(HOPS))], { id: 7, login: 'thief' }, closed);
    expect(thief.ok).toBe(false);
    expect(changeText(thief)).toContain('its board belongs to somebody else');
    expect(await checkChange([change('maps/mapper/hops.json', writeMap(HOPS), { kind: 'changed' })], AUTHOR, closed)).toMatchObject({ ok: true });
  });

  it('turns away a map that would take minutes to play a run in', async () => {
    const parts = [...STEPS.parts, ...Array.from({ length: 20 }, (_, index) => stairs(index))];
    expect(await textOf(change('maps/mapper/slow.json', writeMap({ ...STEPS, killY: -9000, parts })))).toMatch(/There are 1\d{3} solids in one place, and 1000 is the most/);
  });

  it('counts a platform as more than one solid, along its whole way', async () => {
    expect(await checkChange([withLifts(20)], AUTHOR, STATE)).toMatchObject({ ok: true });
    expect(await textOf(withLifts(100))).toMatch(/There are 1\d{3} solids in one place, and 1000 is the most. A moving platform counts as 10/);
  });

  it('reads a file as it will be read from the disk', async () => {
    expect(await checkChange([change('maps/mapper/a.json', `\uFEFF${writeMap(STEPS)}`)], AUTHOR, STATE)).toMatchObject({ ok: true });
    expect(await checkChange([change('maps/mapper/a.json', `\uFEFF\uFEFF${writeMap(STEPS)}`)], AUTHOR, STATE)).toMatchObject({ ok: false });
  });

  it('does not even read a file that is too large', async () => {
    expect(await textOf(change('maps/mapper/a.json', '', { size: LIMITS.file + 1, read: neverRead }))).toContain(`${LIMITS.file}`);
  });

  it('gives no orders to the workflow, and no HTML to the summary', async () => {
    const path = 'maps/mapper/\n::add-mask::x\r##[group]y:::z\u001b[2J\u202E<img src=x>`@you`</pre>';
    const map: MapFile = { ...STEPS, parts: [...STEPS.parts, { id: 'x', type: 'block', min: [0, 0, 0], max: [0, 0, 0] }] };
    const report = await checkChange([change(path), change('maps/mapper/a.json', writeMap(map).replace('"x"', '"::error::##[x]</pre><b>"'))], AUTHOR, STATE);
    const text = changeText(report);
    expect(report.ok).toBe(false);
    expect(text).not.toMatch(/::|##\[|\p{Bidi_Control}|[^\P{Cc}\n]/u);
    expect(text.split('\n').every((line) => /^(?:no {2}|ok {2}| {2}- |This)/.test(line))).toBe(true);
    const summary = changeSummary(report);
    expect(summary.match(/<[^>]*>/g)).toEqual(['<pre>', '</pre>']);
  });

  it('cuts off what a broken map has to say', async () => {
    const parts = Array.from({ length: 200 }, (_, index) => `{"id":"p${index}","type":"blok"}`).join(',');
    const text = await textOf(change('maps/mapper/a.json', writeMap(STEPS).replace(/"parts": \[/, `"parts": [${parts},`)));
    expect(text).toMatch(/And \d+ more\./);
    expect(text.split('\n').length).toBeLessThan(25);
  });
});
