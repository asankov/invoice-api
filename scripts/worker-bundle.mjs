import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { build } from 'esbuild';

// Keep generated Astro HTML and browser bundles behind the Worker's Access guard.
// The Static Assets router does not forward ctx.access to the user Worker.
export async function frontendAssets(directory = '.wrangler/frontend') {
  const assets = {};
  const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript' };
  for (const entry of await readdir(directory, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) {
      continue;
    }
    const file = path.join(entry.parentPath, entry.name);
    const relative = path.relative(directory, file).split(path.sep).join('/');
    const type = types[path.extname(file)];
    if (!type) {
      throw new Error(`Unsupported frontend asset: ${relative}`);
    }
    assets[relative === 'index.html' ? '/' : `/${relative}`] = {
      content: await readFile(file, 'utf8'),
      contentType: `${type}; charset=utf-8`,
    };
  }
  return assets;
}

export async function buildWorker() {
  const assets = await frontendAssets();
  const bundle = await build({
    entryPoints: ['src/index.ts'],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'browser',
    target: 'es2024',
    plugins: [
      {
        name: 'astro-assets',
        setup(build) {
          build.onResolve({ filter: /^ui-assets$/ }, () => ({
            path: 'ui-assets',
            namespace: 'astro-assets',
          }));
          build.onLoad({ filter: /.*/, namespace: 'astro-assets' }, () => ({
            contents: `export default ${JSON.stringify(assets)}`,
            loader: 'js',
          }));
        },
      },
    ],
  });
  return bundle.outputFiles[0].text;
}
