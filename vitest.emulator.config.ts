import { defineConfig } from 'vitest/config';

// Tests that need the Firebase Emulator Suite. Run with `npm run test:emulator`.
export default defineConfig({
  // tests/emulator/auth.test.tsx renders the real AuthProvider.
  esbuild: { jsx: 'automatic' },
  test: {
    environment: 'node',
    include: ['tests/emulator/**/*.test.{ts,tsx}'],
    // Files share one emulator; run them one after another.
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
