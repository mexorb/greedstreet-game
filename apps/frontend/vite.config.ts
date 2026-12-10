import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [react()],
  resolve: {
    alias: {
      '@monopoly/shared': path.resolve(__dirname, '../../packages/shared/src'),
      '@monopoly/game-engine': path.resolve(__dirname, '../../packages/game-engine/src'),
      '@monopoly/rules-engine': path.resolve(__dirname, '../../packages/rules-engine/src'),
      '@monopoly/ui-components': path.resolve(__dirname, '../../packages/ui-components/src'),
    },
  },
  server: {
    port: 3000,
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    commonjsOptions: {
      transformMixedEsModules: true,
    },
  },
});
