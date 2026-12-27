import { expect, it } from 'vitest';

/** Everything that decides how a run goes. It also has to run in Node. */
const SOURCES = import.meta.glob<string>(['../{geometry,hub,map,map-file,replay,room,sandbox}/**/*.ts', '../input/view-angles*.ts', '!../**/*.test.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
});
/**
 * Browsers differ in the last digits of these, so a replay would drift. The
 * library has a sin and cos that do not. Math.atan2 may stay: it only sorts
 * the corners of a face.
 */
const ENGINE_DEPENDENT = /Math\.(a?sinh?|a?cosh?|tanh?|exp|expm1|log\w*|pow|cbrt|hypot)\(/;
const LEAST_FILES = 30;
const ALLOWED_IMPORT = /^(@unsurf\/cs-movement|zod(\/mini)?|@noble\/hashes\/[\w.-]+|\.\/[\w.-]+|\.\.\/(geometry|hub|map|map-file|replay|room|sandbox)\/[\w.-]+|\.\.\/input\/view-angles(\.config)?)$/;

const files = Object.entries(SOURCES);

it('uses no maths that differs between browsers for rooms and physics', () => {
  expect(files.length).toBeGreaterThan(LEAST_FILES);
  expect(files.filter(([, source]) => ENGINE_DEPENDENT.test(source)).map(([file]) => file)).toEqual([]);
});

it('imports nothing that needs a browser', () => {
  const imports = files.flatMap(([file, source]) =>
    [...source.matchAll(/from '([^']+)'/g)].map(([, from = '']) => ({ file, from })),
  );
  expect(imports.length).toBeGreaterThan(LEAST_FILES);
  expect(imports.filter(({ from }) => !ALLOWED_IMPORT.test(from))).toEqual([]);
});
