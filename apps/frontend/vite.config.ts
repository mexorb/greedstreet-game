import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { nodePolyfills } from 'vite-plugin-node-polyfills';

export default defineConfig({
  plugins: [
    react(),
    nodePolyfills({
      include: ['buffer', 'process', 'util'],
      globals: {
        Buffer: true,
        global: true,
        process: true,
      },
      protocolImports: true,
    }),
  ],
  resolve: {
    alias: {
      '@monopoly/shared': path.resolve(__dirname, '../../packages/shared/src'),
      '@monopoly/game-engine': path.resolve(__dirname, '../../packages/game-engine/src'),
      '@monopoly/rules-engine': path.resolve(__dirname, '../../packages/rules-engine/src'),
      '@monopoly/networking': path.resolve(__dirname, '../../packages/networking/src'),
      '@monopoly/modding': path.resolve(__dirname, '../../packages/modding/src'),
      '@monopoly/ui-components': path.resolve(__dirname, '../../packages/ui-components/src'),
    },
  },
  define: {
    'process.env': {},
    global: 'globalThis',
  },
  server: {
    port: 3000,
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
      '/socket.io': {
        target: 'http://localhost:4000',
        ws: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
    commonjsOptions: {
      transformMixedEsModules: true,
    },
  },
  optimizeDeps: {
    include: ['buffer', 'process', 'util'],
    esbuildOptions: {
      define: {
        global: 'globalThis',
      },
    },
  },
});