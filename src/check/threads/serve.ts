import { CHECK_TEXT } from '../check.config';
import { easyWays, mergeWays, pieceWay, scoreWay, tuneWay } from '../measure/ways';
import { proofOf, readRun } from '../proof';
import { findWay } from '../search/find-way';
import { Joiner } from '../search/join';
import { openTable } from './open-table';
import type { Table } from './open-table';
import { toThreadSchema } from './messages.schema';
import type { FromThread, Results, Task, TaskKind } from './messages.schema';
import { TurnTaking } from './turn-taking';

/** Does one piece of work. */
async function workOn({ room, hash, tickRate, lab }: Table, task: Task, isStopped: () => boolean): Promise<Results[TaskKind]> {
  if (task.kind === 'route') return readRun(lab, hash, task.run);
  if (task.kind === 'join') {
    const ticks = await new Joiner(lab, task.seed, new TurnTaking(task.seconds, isStopped)).join(task.stages);
    return ticks === null ? null : proofOf(room, hash, tickRate, ticks);
  }
  const ground = lab.groundOf(task.stage, task.seed);
  switch (task.kind) {
    case 'find':
      return findWay(ground, new TurnTaking(task.seconds, isStopped), task.more, task.route);
    case 'ease':
      return easyWays(ground, task.lessons, task.seconds);
    case 'tune':
      return tuneWay(ground, task.legs, task.seconds, task.within);
    case 'piece':
      return pieceWay(ground, task.before, task.piece, task.lessons, task.seconds);
    case 'merge':
      return mergeWays(ground, task.legs, task.tuned);
    case 'score':
      return scoreWay(ground, task.legs);
  }
  return task satisfies never;
}

/** The whole life of a thread. Give the messages that come in to what comes back. It is the same code for every kind of thread. */
export function serve(send: (message: FromThread) => void): (message: unknown) => void {
  const stopped = new Set<number>();
  let table: Table | null = null;
  const handle = async (raw: unknown): Promise<void> => {
    const message = toThreadSchema.parse(raw);
    switch (message.kind) {
      case 'setup': {
        const opened = openTable(message);
        if (typeof opened === 'string') {
          send({ kind: 'refused', message: opened });
          return;
        }
        table = opened;
        send({ kind: 'ready', hash: opened.hash, stages: opened.room.stages.length + 1 });
        return;
      }
      case 'stop':
        stopped.add(message.id);
        return;
      case 'work': {
        const { id, task } = message;
        if (table === null) throw new Error('Work came before the map.');
        const result = await workOn(table, task, () => stopped.has(id));
        stopped.delete(id);
        send({ kind: 'done', id, result });
      }
    }
  };
  return (raw) => {
    handle(raw).catch((error: unknown) => send({ kind: 'broken', message: CHECK_TEXT.broken(error instanceof Error ? error.message : String(error)) }));
  };
}
