import { expect, it } from 'vitest';
import { readChangeEvent } from './issue-event';

const SHA = 'a1'.repeat(20);
const CHANGE = { number: 3, user: { id: 5, login: 'Some-One' }, head: { sha: SHA } };

function event(change: unknown): string {
  return JSON.stringify({ action: 'synchronize', sender: { id: 6, login: 'somebody-else' }, pull_request: change });
}

it('says who opened a pull request, and not who pushed to it', () => {
  expect(readChangeEvent(event({ ...CHANGE, title: '$(id)' }))).toEqual({ pull_request: CHANGE });
});

it.each([
  ['nothing', ''],
  ['an empty one', '{}'],
  ['one of an issue', '{"issue":{}}'],
  ['nobody', event({ ...CHANGE, user: null })],
  ['no account', event({ ...CHANGE, user: { login: 'a' } })],
  ['a long name', event({ ...CHANGE, user: { id: 5, login: 'a'.repeat(61) } })],
  ['text as a number', event({ ...CHANGE, number: '3' })],
  ['an option of git as a commit', event({ ...CHANGE, head: { sha: '--upload-pack=x' } })],
  ['half a commit', event({ ...CHANGE, head: { sha: SHA.slice(1) } })],
])('takes no event with %s', (_, text) => {
  expect(() => readChangeEvent(text)).toThrow();
});
