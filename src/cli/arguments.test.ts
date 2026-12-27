import { describe, expect, it } from 'vitest';
import { readArguments } from './arguments';

describe('readArguments', () => {
  it('reads what to make', () => {
    expect(readArguments([])).toEqual({ do: 'make', yes: false, install: true });
    expect(readArguments(['my-map', '--mode', 'surf', '--yes', '--no-install', '--package', 'x.tgz'])).toEqual({
      do: 'make', folder: 'my-map', mode: 'surf', yes: true, install: false, spec: 'x.tgz',
    });
  });

  it('reads what to run', () => {
    expect(readArguments(['dev', '--port', '3000'])).toEqual({ do: 'task', task: 'dev', open: false, port: 3000 });
    expect(readArguments(['build'])).toEqual({ do: 'task', task: 'build', open: false });
    expect(readArguments(['--help'])).toEqual({ do: 'help' });
  });

  it('reads what to check', () => {
    expect(readArguments(['check'])).toEqual({ do: 'check', tickRate: 64, seed: 1, patience: 120, measures: false, save: false });
    expect(readArguments(['check', 'my-map', '--ticks', '128', '--seed', '7', '--patience', '30', '--threads', '2', '--hard', '--save'])).toEqual({
      do: 'check', map: 'my-map', tickRate: 128, seed: 7, patience: 30, threads: 2, measures: true, save: true,
    });
  });

  it.each([
    [['check', 'a', 'b'], 'more than one map'],
    [['check', '--ticks', '100'], 'Use 64 or 128'],
    [['check', '--patience', '0'], 'does not work for --patience'],
    [['check', '--threads', 'all'], 'does not work for --threads'],
    [['check', '--port', '3000'], 'does not go with check'],
    [['dev', '--hard'], 'does not go with dev'],
    [['my-map', '--save'], 'does not go with'],
    [['--mode', 'fly'], '"fly" is no kind of map'],
    [['a', 'b'], 'more than one folder'],
    [['--what'], '--what'],
    [['--mode'], '--mode'],
    [['dev', '--port', '99999'], 'is no port'],
    [['dev', '--mode', 'kz'], 'does not go with dev'],
    [['my-map', '--port', '3000'], 'does not go with'],
  ])('refuses %j in plain words', (args, words) => {
    expect(() => readArguments(args)).toThrow(expect.objectContaining({ exitCode: 2, message: expect.stringContaining(words) }));
  });
});
