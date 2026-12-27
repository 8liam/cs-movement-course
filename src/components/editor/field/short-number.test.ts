import { expect, it } from 'vitest';
import { shortNumber } from './short-number';

it.each([
  [128, 5, '128'],
  [-1234.56789, 5, '-1235'],
  [-1234.56789, 8, '-1234.57'],
  [0.1234567, 5, '0.123'],
  [12.000001, 5, '12'],
  [-0.00001, 5, '0'],
  [1234567, 5, '1234567'],
])('writes %d in %d digits as %s', (value, digits, wanted) => {
  expect(shortNumber(value, digits)).toBe(wanted);
});
