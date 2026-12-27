import { CHECK_TEXT } from '../check.config';
import { RESULT_SCHEMAS, fromThreadSchema } from './messages.schema';
import type { FromThread, Results, Setup, Task, TaskKind, ToThread } from './messages.schema';
import type { OpenThread, Thread } from './threads.types';

type TaskOf<Kind extends TaskKind> = Extract<Task, { kind: Kind }>;
export type Ready = Extract<FromThread, { kind: 'ready' | 'refused' }>;

interface Job {
  readonly id: number;
  readonly task: Task;
  readonly settle: (result: unknown) => void;
  readonly fail: (reason: Error) => void;
}

/** Work that was given to the pool. */
export interface Working<Result> {
  readonly result: Promise<Result>;
  /** Asks for an early end. What there is by then still comes. */
  readonly stop: () => void;
}

/** Some threads that all have the same map in front of them. Each does one piece of work at a time. */
export class Pool {
  /** What the threads say to the map. */
  readonly ready: Promise<Ready>;
  private readonly threads: readonly Thread[];
  private readonly idle: Thread[] = [];
  private readonly waiting: Job[] = [];
  private readonly running = new Map<Thread, Job>();
  private count = 0;
  private broken: Error | null = null;
  private closing: Promise<unknown> | null = null;
  private sayReady: (ready: Ready) => void = () => {};
  private sayBroken: (reason: Error) => void = () => {};

  constructor(open: OpenThread, threads: number, setup: Setup) {
    this.ready = new Promise((resolve, reject) => {
      this.sayReady = resolve;
      this.sayBroken = reject;
    });
    // Whoever waits for it hears of it. Nobody may be waiting.
    this.ready.catch(() => {});
    this.threads = Array.from({ length: threads }, () => {
      const thread: Thread = open({ onMessage: (message) => this.hear(thread, message), onError: (error) => this.fail(error) });
      thread.send(setup);
      return thread;
    });
  }

  run<Kind extends TaskKind>(task: TaskOf<Kind> & { readonly kind: Kind }): Working<Results[Kind]> {
    const id = this.count++;
    const result = new Promise<unknown>((settle, fail) => {
      if (this.broken !== null) {
        fail(this.broken);
        return;
      }
      this.waiting.push({ id, task, settle, fail });
      this.next();
    }).then((raw): Results[Kind] => RESULT_SCHEMAS[task.kind].parse(raw));
    return { result, stop: () => this.stop(id) };
  }

  /** Ends all threads, whatever they are doing. Work that was not done fails with this reason. */
  async close(reason = new DOMException(CHECK_TEXT.stopped, 'AbortError')): Promise<void> {
    this.fail(reason);
    this.closing ??= Promise.all(this.threads.map((thread) => thread.close()));
    await this.closing;
  }

  private hear(thread: Thread, raw: unknown): void {
    if (this.broken !== null) return;
    const message = fromThreadSchema.safeParse(raw);
    if (!message.success) {
      this.fail(message.error);
      return;
    }
    const { data } = message;
    switch (data.kind) {
      case 'broken':
        this.fail(new Error(data.message));
        return;
      case 'refused':
        this.sayReady(data);
        return;
      case 'ready':
        this.sayReady(data);
        break;
      case 'done':
        this.running.get(thread)?.settle(data.result);
        this.running.delete(thread);
    }
    this.idle.push(thread);
    this.next();
  }

  private next(): void {
    while (this.idle.length > 0 && this.waiting.length > 0) {
      const [thread, job] = [this.idle.shift(), this.waiting.shift()];
      if (thread === undefined || job === undefined) return;
      this.running.set(thread, job);
      thread.send({ kind: 'work', id: job.id, task: job.task });
    }
  }

  private stop(id: number): void {
    for (const [thread, job] of this.running) if (job.id === id) thread.send({ kind: 'stop', id } satisfies ToThread);
  }

  private fail(reason: Error): void {
    if (this.broken !== null) return;
    this.broken = reason;
    this.sayBroken(reason);
    for (const { fail } of [...this.running.values(), ...this.waiting]) fail(reason);
    this.running.clear();
    this.waiting.length = 0;
  }
}
