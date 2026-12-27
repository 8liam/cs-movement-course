import { defineConfig } from 'vitest/config';

/** The playground, for work on this package. The package itself is built by tsdown. */
export default defineConfig({
  root: 'playground',
  // Tailnet hosts reach the server under their own name.
  server: { allowedHosts: ['.ts.net'] },
  test: {
    root: '.',
    include: ['src/**/*.test.ts', 'playground/**/*.test.ts', 'tools/**/*.test.ts'],
    environment: 'node',
    maxWorkers: 3,
    // The machines of GitHub take about ten times as long for the searches. This only ends a test that hangs.
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
