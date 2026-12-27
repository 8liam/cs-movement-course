import { describe, expect, it } from 'vitest';

const FILES = import.meta.glob<string>(['./**/*.ts', '!./**/*.test.ts'], { query: '?raw', import: 'default', eager: true });

describe('the engine', () => {
  // The second typecheck finds the DOM. Node has the same types there, so this looks for its modules.
  it('has nothing of Node in it apart from its thread', () => {
    const withNode = Object.entries(FILES).filter(([, code]) => /from 'node:/.test(code)).map(([path]) => path);
    expect(withNode.toSorted()).toEqual(['./node-checker.ts', './node-thread.ts']);
  });

  // The physics may not be copied into this package.
  it('imports the physics by its name only', () => {
    const physics = Object.values(FILES).flatMap((code) => [...code.matchAll(/from '([^']*cs-movement[^']*)'/g)].map(([, name]) => name));
    expect(new Set(physics)).toEqual(new Set(['@unsurf/cs-movement']));
  });
});
