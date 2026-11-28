import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: 'unit:integrations/dealport',
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
