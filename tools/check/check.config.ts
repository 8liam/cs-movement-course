/** What is tried when nothing is asked for: one map of each kind for beginners, a harder one of each that is found soon, and one with a booster and platforms. */
export const QUICK_MAPS = ['bhop', 'kz', 'surf', 'kz-spire', 'kz-hard', 'surf-needle', 'bhop-lifts'] as const;

export const DEFAULTS = { seeds: '1', threads: '4', patience: '30' } as const;
/** These have to be found, or the script fails. The others may take longer than it waits. */
export const NEEDED: readonly string[] = ['bhop', 'kz', 'surf'];

export const RUNS_FOLDER = 'fixtures/runs';
