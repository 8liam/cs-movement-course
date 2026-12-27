import { el } from '../../utils/dom';
import { NOTICES } from './notice.config';
import type { NoticeKind } from './notice.config';

/** What is shown instead of the game on a device that cannot play it, and why. */
export function buildNotice(title: string, kind: NoticeKind): HTMLElement {
  const notice = NOTICES[kind];
  return el('main', 'notice', el('h1', '', title), el('p', '', el('strong', '', notice.title), ` ${notice.text}`));
}
