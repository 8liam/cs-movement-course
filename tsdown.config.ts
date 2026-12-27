import { defineConfig } from 'tsdown';

const CSS_IMPORT = /^import ["'][^"']+\.css["'];\n/gm;

export default defineConfig({
  entry: { index: 'src/index.ts', client: 'src/client/client.ts' },
  platform: 'neutral',
  target: 'es2023',
  dts: true,
  // Left as imports for the bundler of whoever uses the client.
  deps: { neverBundle: [/\.css$/] },
  copy: [{ from: 'src/client/client.css', to: 'dist/client' }],
  plugins: [
    {
      // TypeScript refuses a css import in a project without types for it, so the types go without.
      name: 'types-without-css',
      renderChunk: (code, chunk) =>
        chunk.fileName.endsWith('.d.ts') ? { code: code.replace(CSS_IMPORT, ''), map: null } : null,
    },
  ],
});
