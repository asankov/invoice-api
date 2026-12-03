import { mkdir, writeFile } from 'node:fs/promises';
import { buildWorker } from './worker-bundle.mjs';

await mkdir('.wrangler/build', { recursive: true });
await writeFile('.wrangler/build/worker.js', await buildWorker());
