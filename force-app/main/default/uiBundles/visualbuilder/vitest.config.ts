import path from 'path';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Mirrors vite.config.ts's resolve aliases (tsconfig.json's "paths") so
  // component tests that import shadcn/ui primitives via the "@/*" alias -
  // the mandatory convention per AGENT.md - resolve under plain `vitest run`
  // (vitest.config.ts, not vite.config.ts's embedded `test` block, is what
  // `npx vitest run` picks up by default in this project).
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@api': path.resolve(__dirname, './src/api'),
      '@components': path.resolve(__dirname, './src/components'),
      '@utils': path.resolve(__dirname, './src/utils'),
      '@styles': path.resolve(__dirname, './src/styles'),
      '@assets': path.resolve(__dirname, './src/assets'),
    },
  },
  test: {
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    globals: true,
    environment: 'jsdom',
    setupFiles: './vitest.setup.ts',
  },
});
