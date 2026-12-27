import { CHECKS } from './checks';

/** What the script calls, in every browser and in Node. */
export const names = Object.keys(CHECKS);

export async function run(name: string): Promise<string> {
  const check = CHECKS[name];
  if (check === undefined) throw new Error(`No check "${name}".`);
  return check();
}
