import { defineConfig } from 'tsdown';

/** The worker of the editor: only an import of our own package, by its name. So Vite prepares what is behind it before a page asks, like the rest of the editor. */
const WORKER_FILE = 'check-worker.js';
const WORKER_SOURCE = './browser-worker.ts';
const WORKER_CODE = "import 'cs-movement-course/check-thread';\n";

const CSS_IMPORT = /^import ["'][^"']+\.css["'];\n/gm;

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    client: 'src/client/client.ts',
    // The boards, the command and the plugin run in Node. What the plugin puts on a page are the three after it.
    board: 'src/board/board.ts',
    cli: 'src/cli/cli.ts',
    vite: 'src/vite/vite.ts',
    page: 'src/page/page.ts',
    workshop: 'src/workshop/workshop.ts',
    editor: 'src/editor/editor.ts',
    // The threads of the check: for browsers and for Node.
    'check-thread': 'src/check/browser-thread.ts',
    'check-node': 'src/check/node-thread.ts',
  },
  platform: 'neutral',
  target: 'es2023',
  dts: true,
  // Left as imports for the bundler of whoever uses the client.
  deps: { neverBundle: [/\.css$/, /^node:/] },
  copy: [
    { from: 'src/client/client.css', to: 'dist/client' },
    { from: 'src/client/viewer.css', to: 'dist/client' },
    { from: 'src/client/tokens.css', to: 'dist/client' },
    { from: 'src/client/hud.css', to: 'dist/client' },
    { from: 'src/workshop/workshop.css', to: 'dist/workshop' },
    { from: 'src/editor/editor.css', to: 'dist/editor' },
  ],
  plugins: [
    {
      name: 'check-worker',
      transform: (code, id) => (id.endsWith('browser-checker.ts') ? { code: code.replace(WORKER_SOURCE, `./${WORKER_FILE}`), map: null } : null),
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: WORKER_FILE, source: WORKER_CODE });
      },
    },
    {
      // TypeScript refuses a css import in a project without types for it, so the types go without.
      name: 'types-without-css',
      renderChunk: (code, chunk) =>
        chunk.fileName.endsWith('.d.ts') ? { code: code.replace(CSS_IMPORT, ''), map: null } : null,
    },
  ],
});
