import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Tests format dates in the users' timezone, independent of the machine running them.
process.env.TZ = 'Asia/Jakarta';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    exclude: ['lucide-react'],
  },
  server: {
    headers: {
      "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'shared/**/*.test.ts'],
    css: false,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}', 'shared/**/*.ts'],
      exclude: ['src/**/*.test.{ts,tsx}', 'shared/**/*.test.ts', 'src/test/**', 'src/main.tsx', 'src/vite-env.d.ts'],
    },
  },
});
