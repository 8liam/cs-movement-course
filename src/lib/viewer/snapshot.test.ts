import { describe, expect, it } from 'vitest';
import { Snapshot } from './snapshot';

describe('Snapshot', () => {
  it('puts back what was changed, taken away or added, in the same objects', () => {
    const spot = { x: 1 };
    const [list, numbers, seen, names] = [[1, 2, 3], new Float64Array([1, 2]), new Map([['a', spot]]), new Set([1])];
    const root: Record<string, unknown> = { spot, list, numbers, gone: 'here', seen, names };
    root['self'] = root;
    const snapshot = new Snapshot(root, new Set());
    spot.x = 5;
    list.length = 1;
    numbers[1] = 9;
    seen.clear();
    names.add(2);
    delete root['gone'];
    root['spot'] = null;
    root['more'] = 1;
    snapshot.restore();
    expect(root).toEqual({ spot: { x: 1 }, list: [1, 2, 3], numbers: new Float64Array([1, 2]), gone: 'here', seen: new Map([['a', spot]]), names: new Set([1]), self: root });
    expect(root['spot']).toBe(spot);
    expect(root['list']).toBe(list);
  });

  it('can be used again, after what it holds was changed once more', () => {
    const root = { deep: { list: [1] } };
    const snapshot = new Snapshot(root, new Set());
    for (const value of [2, 3]) {
      root.deep.list.push(value);
      snapshot.restore();
      expect(root.deep.list).toEqual([1]);
    }
  });

  it('leaves alone what is fixed', () => {
    const world = { walls: 1 };
    const root = { world };
    const snapshot = new Snapshot(root, new Set([world]));
    world.walls = 2;
    snapshot.restore();
    expect(world.walls).toBe(2);
    expect(snapshot.size).toBe(1);
  });

  it('refuses numbers that it would bring back wrong', () => {
    expect(() => new Snapshot({ numbers: new Uint8Array(1) }, new Set())).toThrow(/kind of numbers/);
  });
});
