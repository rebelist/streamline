import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts', 'tests/integration/**/*.test.ts'],
    environment: 'node',
    testTimeout: 15_000,
    coverage: {
      provider: 'v8',
      // The React components are covered by the end-to-end tests, which this does not measure.
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.d.ts', 'src/preload/**', 'src/main/index.ts', 'src/main/window.ts'],
      reporter: ['text-summary', 'html', 'lcov'],
    },
  },
});
