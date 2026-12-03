import { defineConfig } from 'vitest/config';
export default defineConfig({
  test: {
    maxWorkers: 2,
    environment: 'jsdom',
    include: ['frontend/**/*.test.{ts,tsx}'],
    setupFiles: ['frontend/test-setup.ts'],
  },
});
