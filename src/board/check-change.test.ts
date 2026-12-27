import { describe, expect, it } from 'vitest';
import { emptyMap } from '../lib/map-file/empty-map';
import { layMap } from '../lib/map-file/lay-map';
import { LIMITS } from '../lib/map-file/map-file.config';
import type { MapFile } from '../lib/map-file/map-file.types';
import { mapHash } from '../lib/map-file/map-hash';
import { writeMap } from '../lib/map-file/write-map';
import { changeSummary, changeText, checkChange } from './check-change';
import type { FileChange } from './check-change';
import { makeBoard } from './make-board';

const HOPS = emptyMap('bhop');
const STEPS = emptyMap('kz');
const BOARDS = [makeBoard('hops', mapHash(layMap(HOPS)), [])];

function change(path: string, content: string | Uint8Array = writeMap(STEPS), more: Partial<FileChange> = {}): FileChange {
  const bytes = typeof content === 'string' ? new TextEncoder().encode(content) : content;
  return { path, kind: 'added', mode: '100644', size: bytes.length, read: () => Promise.resolve(bytes), ...more };
}

function neverRead(): Promise<Uint8Array> {
  return Promise.reject(new Error('It was read.'));
}

async function textOf(...changes: readonly FileChange[]): Promise<string> {
  return changeText(await checkChange(changes, BOARDS));
}

describe('a pull request', () => {
  it('may bring maps, new ones and new versions', async () => {
    const report = await checkChange([change('maps/steps.json'), change('maps/hops.json', writeMap({ ...HOPS, killY: -500 }), { kind: 'changed' })], BOARDS);
    expect(report.ok).toBe(true);
    expect(changeText(report)).toMatch(/ok {2}maps\/steps\.json\n.*A new map[^]*ok {2}maps\/hops\.json\n.*new, empty board/);
    expect(await textOf(change('maps/hops.json', writeMap({ ...HOPS, title: 'Other' }), { kind: 'changed' }))).toContain('keeps its board');
  });

  it.each([
    '.github/workflows/runs.yml', 'README.md', 'boards/x.json', 'scripts/judge-run.ts', 'maps/deep/er.json', 'maps/x.txt', 'maps/X.json', 'maps/hub.json',
    'maps/con.json', 'maps/.json', 'maps/../x.json', '../maps/x.json', '/maps/x.json', 'Maps/x.json', 'maps/a b.json', 'maps/$(id).json', 'maps/-rf.json\n', 'maps//x.json', 'maps',
  ])('may not touch %j', async (path) => {
    const good = change('maps/steps.json');
    expect(await checkChange([good, change(path)], BOARDS)).toMatchObject({ ok: false });
  });

  it('may not bring links, programs or empty requests, and take nothing away', async () => {
    expect(await textOf(change('maps/a.json', '/etc/passwd', { mode: '120000' }))).toContain('not a plain file');
    expect(await textOf(change('maps/a.json', undefined, { mode: '100755' }))).toContain('not a plain file');
    expect(await textOf(change('maps/a.json', '', { mode: '160000' }))).toContain('not a plain file');
    expect(await textOf(change('maps/hops.json', '', { kind: 'other' }))).toContain('takes a map away');
    expect(await textOf()).toContain('changes nothing');
    expect(await textOf(...Array.from({ length: 21 }, (_, index) => change(`maps/a${index}.json`)))).toContain('21 files');
  });

  it('says what is wrong with a map', async () => {
    expect(await textOf(change('maps/a.json', writeMap(STEPS).replace('"block"', '"blok"')))).toContain('blok');
    expect(await textOf(change('maps/a.json', Uint8Array.of(0xff, 0xfe)))).toContain('UTF-8');
    expect(await textOf(change('maps/a.json', writeMap({ ...STEPS, zones: [] })))).toContain('needs a start and a finish');
    expect(await textOf(change('maps/a.json', writeMap(HOPS)))).toContain('the same map as hops');
    expect(await textOf(change('maps/a.json'), change('maps/b.json'))).toContain('the same map as a');
  });

  it('does not even read a file that is too large', async () => {
    expect(await textOf(change('maps/a.json', '', { size: LIMITS.file + 1, read: neverRead }))).toContain(`${LIMITS.file}`);
  });

  it('gives no orders to the workflow, and no HTML to the summary', async () => {
    const path = 'maps/\n::add-mask::x\r##[group]y:::z\u001b[2J\u202E<img src=x>`@you`</pre>';
    const map: MapFile = { ...STEPS, parts: [...STEPS.parts, { id: 'x', type: 'block', min: [0, 0, 0], max: [0, 0, 0] }] };
    const report = await checkChange([change(path), change('maps/a.json', writeMap(map).replace('"x"', '"::error::##[x]</pre><b>"'))], BOARDS);
    const text = changeText(report);
    expect(report.ok).toBe(false);
    expect(text).not.toMatch(/::|##\[|\p{Bidi_Control}|[^\P{Cc}\n]/u);
    expect(text.split('\n').every((line) => /^(?:no {2}|ok {2}| {2}- |This)/.test(line))).toBe(true);
    const summary = changeSummary(report);
    expect(summary.match(/<[^>]*>/g)).toEqual(['<pre>', '</pre>']);
  });

  it('cuts off what a broken map has to say', async () => {
    const parts = Array.from({ length: 200 }, (_, index) => `{"id":"p${index}","type":"blok"}`).join(',');
    const text = await textOf(change('maps/a.json', writeMap(STEPS).replace(/"parts": \[/, `"parts": [${parts},`)));
    expect(text).toMatch(/And \d+ more\./);
    expect(text.split('\n').length).toBeLessThan(25);
  });
});
