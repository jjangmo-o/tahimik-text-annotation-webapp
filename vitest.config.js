import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // The project also has a pre-existing suite in tests/*.test.mjs run via
    // Node's built-in `node --test` runner (see HANDOFF.md) - Vitest's
    // default glob would otherwise pick those up too and fail to parse them.
    include: ['src/**/__tests__/**/*.test.{js,jsx}'],
  },
});
