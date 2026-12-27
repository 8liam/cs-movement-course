import { defineConfig } from 'tsdown';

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
  },
  platform: 'neutral',
  target: 'es2023',
  dts: true,
  // Left as imports for the bundler of whoever uses the client.
  deps: { neverBundle: [/\.css$/, /^node:/] },
  copy: [
    { from: 'src/client/client.css', to: 'dist/client' },
    { from: 'src/workshop/workshop.css', to: 'dist/workshop' },
    { from: 'src/editor/editor.css', to: 'dist/editor' },
  ],
  plugins: [
    {
      // TypeScript refuses a css import in a project without types for it, so the types go without.
      name: 'types-without-css',
      renderChunk: (code, chunk) =>
        chunk.fileName.endsWith('.d.ts') ? { code: code.replace(CSS_IMPORT, ''), map: null } : null,
    },
  ],
});
