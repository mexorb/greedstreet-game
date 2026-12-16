import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@greedstreet/shared': path.resolve(__dirname, '../../packages/shared/src'),
      '@greedstreet/game-engine': path.resolve(__dirname, '../../packages/game-engine/src'),
      '@greedstreet/rules-engine': path.resolve(__dirname, '../../packages/rules-engine/src'),
      '@greedstreet/networking': path.resolve(__dirname, '../../packages/networking/src'),
      '@greedstreet/modding': path.resolve(__dirname, '../../packages/modding/src'),
      '@greedstreet/ui-components': path.resolve(__dirname, '../../packages/ui-components/src'),
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.tsx'],
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: ['node_modules/', 'src/test/', '**/*.d.ts', '**/*.config.*', 'dist/'],
    },
    globals: true,
  },
});