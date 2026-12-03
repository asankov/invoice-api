import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

export default defineConfig({
  srcDir: './frontend',
  outDir: './.wrangler/frontend',
  integrations: [react()],
});
