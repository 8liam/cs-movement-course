import { posix, win32 } from 'node:path';
import { describe, expect, it } from 'vitest';
import { idProblem } from '../lib/map-folder/map-id';
import { placeOf, slugOf, titleOf } from './names';

const never = (): boolean => false;

describe('slugOf', () => {
  it.each([
    ['My First Map!', 'my-first-map'],
    ['Über Hop', 'uber-hop'],
    ["Liz's   map_2", 'lizs-map-2'],
    ['--a--', 'a'],
    ['滑翔', 'my-map'],
    ['', 'my-map'],
    ['Hub', 'hub-map'],
    ['CON', 'con-map'],
    ['com1', 'com1-map'],
    ['vite', 'vite-map'],
    ['node_modules', 'node-modules'],
    ['cs-movement-course', 'cs-movement-course-map'],
  ])('makes %j into %j', (title, slug) => {
    expect(slugOf(title)).toBe(slug);
  });

  it('always gives a name a map can have', () => {
    for (const title of ['x'.repeat(200), `${'x'.repeat(59)} yy`, '../../etc', 'a/b\\c', '\0', '🙂']) expect(idProblem(slugOf(title))).toBeNull();
  });
});

describe('titleOf', () => {
  it.each([['my-first-map', 'My first map'], ['Surf_Day', 'Surf Day'], ['-', 'My map']])('makes %j into %j', (name, title) => {
    expect(titleOf(name)).toBe(title);
  });
});

describe('placeOf', () => {
  it('makes the last part a good name and leaves the rest alone', () => {
    expect(placeOf('My Map', '/home/Me', posix, never)).toEqual({ folder: '/home/Me/my-map', title: 'My Map' });
    expect(placeOf('../Games/My Map/', '/home/Me', posix, never)).toEqual({ folder: '/home/Games/my-map', title: 'My Map' });
  });

  it('knows the paths of Windows', () => {
    expect(placeOf('D:\\My Games\\Über Hop', 'C:\\Users\\Me', win32, never)).toEqual({ folder: 'D:\\My Games\\uber-hop', title: 'Über Hop' });
    expect(placeOf('games/My Map', 'C:\\Users\\Me', win32, never)).toEqual({ folder: 'C:\\Users\\Me\\games\\my-map', title: 'My Map' });
    expect(placeOf('nul', 'C:\\Users\\Me', win32, never).folder).toContain('nul-map');
  });

  it('keeps the name of a folder that is there', () => {
    expect(placeOf('.', '/home/My_Map', posix, () => true)).toEqual({ folder: '/home/My_Map', title: 'My Map' });
  });
});
