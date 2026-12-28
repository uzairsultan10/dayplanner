import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const fromRoot = (path: string) => fileURLToPath(new URL(path, import.meta.url));

// Pure TypeScript tests: no browser or DOM needed. Aliases mirror tsconfig.json.
export default defineConfig({
  resolve: {
    alias: {
      '@config': fromRoot('./src/config/index.ts'),
      '@types': fromRoot('./src/types/index.ts'),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
