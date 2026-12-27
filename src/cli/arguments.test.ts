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

  it.each([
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
