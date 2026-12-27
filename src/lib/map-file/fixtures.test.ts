import { describe, expect, it } from 'vitest';
import { FIXTURE_TEXTS, mustRead } from '../testing/map-files';
import { describeRoom } from '../testing/room-suite';
import { layMap, roomOf } from './lay-map';
import { mapHash } from './map-hash';
import { isMapId, readMap } from './read-map';
import { writeMap } from './write-map';

const MAIN = ['bhop', 'kz', 'surf-orbit'];
/** What a file may be warned about, because it is meant to be so. */
const KNOWN_WARNINGS = new Map([['surf-hard', /bends toward the side that is ridden/]]);

describe('the fixture maps', () => {
  it('are there', () => {
    expect([...FIXTURE_TEXTS.keys()]).toEqual(expect.arrayContaining(MAIN));
  });

  it('are all different, and stay what they are when laid out again', () => {
    const hashes = [...FIXTURE_TEXTS].map(([id, text]) => mapHash(layMap(mustRead(text), id)));
    expect(new Set(hashes).size).toBe(FIXTURE_TEXTS.size);
    expect([...FIXTURE_TEXTS].map(([id, text]) => mapHash(layMap(mustRead(text), id)))).toEqual(hashes);
  });
});

for (const [id, text] of FIXTURE_TEXTS) {
  describe(`${id}: file`, () => {
    it('reads without a warning nobody knows of', () => {
      const reading = readMap(text);
      expect(isMapId(id)).toBe(true);
      expect(reading.ok).toBe(true);
      const known = KNOWN_WARNINGS.get(id);
      const warnings = reading.ok ? reading.warnings.map(({ message }) => message) : [];
      expect(warnings.filter((message) => known?.test(message) !== true)).toEqual([]);
    });

    it('is written the way writeMap writes it', () => {
      expect(writeMap(mustRead(text))).toBe(text);
    });
  });
  describeRoom(roomOf(id, mustRead(text)));
}
