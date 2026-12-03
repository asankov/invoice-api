import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { build } from 'esbuild';

// One bundler for deployment and runtime tests. Browser assets are imported as
// text, so the browser script never executes inside the server's module graph.
export async function buildWorker() {
  const bundle = await build({
    entryPoints: ['src/index.ts'],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'browser',
    target: 'es2024',
    alias: { 'ui-app-source': path.resolve('public/app.js') },
    loader: { '.html': 'text', '.css': 'text' },
    plugins: [
      {
        name: 'browser-script-as-text',
        setup(build) {
          build.onLoad({ filter: /[/\\]public[/\\]app\.js$/ }, async ({ path }) => ({
            contents: await readFile(path, 'utf8'),
            loader: 'text',
          }));
        },
      },
    ],
  });
  return bundle.outputFiles[0].text;
}
