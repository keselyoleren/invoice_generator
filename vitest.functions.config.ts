import { defineConfig } from 'vitest/config';

// Tests of Cloud Functions triggers, against the Firestore and Functions emulators.
// Run with `npm run test:functions`. Kept apart from tests/emulator: with triggers
// writing in the background, the Node client's listeners there become flaky.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/functions/**/*.test.ts'],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
