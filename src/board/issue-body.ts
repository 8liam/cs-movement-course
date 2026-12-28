import { FORM_FIELDS } from './board.config';
import type { Refusal } from './board.config';
import { BOARD_LIMITS, ISSUE_BODY_LIMIT, RUN_PATTERN } from './board-file.config';
import { readName } from './board-map';
import type { BoardMap } from './board-map';

export type IssueReading =
  | { readonly ok: true; readonly map: BoardMap; readonly run: string }
  | { readonly ok: false; readonly reason: Refusal };

const FENCE = '```';

/** The form puts a run between two lines of its own, so that GitHub does not read it as Markdown. */
function withoutFence(text: string): string {
  if (!text.startsWith(FENCE) || !text.endsWith(FENCE)) return text;
  const from = text.indexOf('\n');
  return from === -1 ? text : text.slice(from + 1, -FENCE.length).trim();
}

/**
 * Finds the two fields of the form in the body of an issue. The body is whatever a stranger wrote. Only a name
 * that could be one of a map and text that could be one of a run come out of here.
 */
export function readIssueBody(body: string | null): IssueReading {
  if (body === null) return { ok: false, reason: 'no-form' };
  if (body.length > ISSUE_BODY_LIMIT) return { ok: false, reason: 'too-big' };
  const text = body.replaceAll('\r\n', '\n').trim();
  const split = text.indexOf(`\n${FORM_FIELDS.run}\n`);
  if (!text.startsWith(`${FORM_FIELDS.map}\n`) || split === -1) return { ok: false, reason: 'no-form' };
  const map = readName(text.slice(FORM_FIELDS.map.length, split).trim());
  const run = withoutFence(text.slice(split + FORM_FIELDS.run.length + 1).trim());
  if (!RUN_PATTERN.test(run)) return { ok: false, reason: 'no-form' };
  if (run.length > BOARD_LIMITS.run) return { ok: false, reason: 'too-big' };
  if (map === null) return { ok: false, reason: 'no-map' };
  return { ok: true, map, run };
}
