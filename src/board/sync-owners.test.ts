import { readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { emptyMap } from '../lib/map-file/empty-map';
import { makeRepository } from '../lib/testing/board-repository';
import type { TestRepository } from '../lib/testing/board-repository';
import { BoardFolder } from './board-folder';
import { syncOwners } from './sync-owners';

const ACCOUNTS: Readonly<Record<string, number>> = { mapper: 42, other: 7, 'new-name': 42 };
let repository: TestRepository;
let asked: string[];

function ask(owner: string): Promise<number | null> {
  asked.push(owner);
  return Promise.resolve(ACCOUNTS[owner] ?? null);
}

beforeEach(async () => {
  asked = [];
  repository = await makeRepository({ 'mapper/hops': emptyMap('bhop'), 'other/hops': emptyMap('kz') });
});
afterEach(() => repository.remove());

describe('writing down the owners', () => {
  it('asks once for each folder', async () => {
    expect(await syncOwners(repository.root, ask)).toEqual({ paths: ['owners/mapper.json', 'owners/other.json'], notes: [] });
    expect(await readFile(join(repository.root, 'owners', 'mapper.json'), 'utf8')).toBe('{\n  "version": 1,\n  "id": 42\n}\n');
    expect(await new BoardFolder(repository.root).owners()).toEqual(new Map([['mapper', 42], ['other', 7]]));
    expect(await syncOwners(repository.root, ask)).toEqual({ paths: [], notes: [] });
    expect(asked).toEqual(['mapper', 'other']);
  });

  it('keeps the old name of an account when its folder gets the new one, so that nobody can take it', async () => {
    await syncOwners(repository.root, ask);
    await rename(join(repository.root, 'maps', 'mapper'), join(repository.root, 'maps', 'new-name'));
    expect(await syncOwners(repository.root, ask)).toEqual({ paths: ['owners/new-name.json'], notes: [] });
    expect(await new BoardFolder(repository.root).owners()).toEqual(new Map([['mapper', 42], ['new-name', 42], ['other', 7]]));
  });

  it('says so when there is no such account, and writes nothing', async () => {
    const { paths, notes } = await syncOwners(repository.root, () => Promise.resolve(null));
    expect(paths).toEqual([]);
    expect(notes).toEqual([expect.stringContaining('no account mapper'), expect.stringContaining('no account other')]);
  });

  it.each(['{"version":1,"id":0}', '{"version":1,"id":"42"}', '{}'])('stops at a broken file: %s', async (text) => {
    await syncOwners(repository.root, ask);
    await writeFile(join(repository.root, 'owners', 'mapper.json'), text);
    await expect(syncOwners(repository.root, ask)).rejects.toThrow();
  });
});
