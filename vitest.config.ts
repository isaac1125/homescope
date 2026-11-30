import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@homescope/shared': resolve(__dirname, 'shared/src/index.ts'),
      '@homescope/server': resolve(__dirname, 'server/src/index.ts'),
      '@': resolve(__dirname, 'web/src'),
    },
  },
  test: {
    environment: 'node',
    include: [
      'shared/src/**/*.spec.ts',
      'server/src/**/*.spec.ts',
      'api/**/*.spec.ts',
      'web/src/**/*.spec.ts',
    ],
  },
});
