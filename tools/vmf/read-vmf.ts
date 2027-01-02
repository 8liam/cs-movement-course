import type { VmfNode } from './vmf.types.ts';

interface OpenNode {
  readonly name: string;
  readonly entries: [string, string][];
  readonly children: VmfNode[];
}

const PAIR = /^"([^"]*)"\s+"([^"]*)"$/;

function close({ name, entries, children }: OpenNode): VmfNode {
  return { name, entries, keys: new Map(entries), children };
}

/** Reads the text of a VMF: a name, and then its keys and blocks between braces, each on a line of its own. */
export function readVmf(text: string): VmfNode {
  const open: OpenNode[] = [{ name: '', entries: [], children: [] }];
  let name = '';
  for (const [index, raw] of text.split('\n').entries()) {
    const line = raw.trim();
    const top = open.at(-1);
    if (top === undefined) throw new Error(`Line ${index + 1}: a brace closes nothing.`);
    if (line === '' || line.startsWith('//')) continue;
    if (line === '{') {
      open.push({ name, entries: [], children: [] });
      continue;
    }
    if (line === '}') {
      open.pop();
      const parent = open.at(-1);
      if (parent === undefined) throw new Error(`Line ${index + 1}: a brace closes nothing.`);
      parent.children.push(close(top));
      continue;
    }
    const pair = PAIR.exec(line);
    if (pair === null) name = line;
    else top.entries.push([pair[1] ?? '', pair[2] ?? '']);
  }
  const [root] = open;
  if (root === undefined || open.length !== 1) throw new Error('A brace is not closed.');
  return close(root);
}
