import { expect, it } from 'vitest';
import { readChangeAuthor } from './issue-event';

it('says who opened a pull request, and not who pushed to it', () => {
  const event = { action: 'synchronize', sender: { login: 'somebody-else' }, pull_request: { number: 3, user: { id: 5, login: 'Some-One' } } };
  expect(readChangeAuthor(JSON.stringify(event))).toEqual({ id: 5, login: 'Some-One' });
});

it.each(['', '{}', '{"issue":{}}', '{"pull_request":{"user":null}}', '{"pull_request":{"user":{"login":"a"}}}', JSON.stringify({ pull_request: { user: { id: 5, login: 'a'.repeat(61) } } })])('takes no other event: %s', (text) => {
  expect(() => readChangeAuthor(text)).toThrow();
});
