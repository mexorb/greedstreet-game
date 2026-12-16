import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';

function swVersionInjectionPlugin(): Plugin {
  let outDir = 'dist';
  let isSsr = false;
  return {
    name: 'greedstreet-sw-version',
    apply: 'build',
    configResolved(resolved) {
      outDir = path.resolve(resolved.root, resolved.build.outDir);
      isSsr = Boolean(resolved.build.ssr);
    },
    closeBundle() {
      if (isSsr) return;
      const swPath = path.join(outDir, 'sw.js');
      if (!fs.existsSync(swPath)) return;
      const assetsDir = path.join(outDir, 'assets');
      const assetFiles = fs.existsSync(assetsDir) ? fs.readdirSync(assetsDir).sort() : [];
      const hash = crypto
        .createHash('sha256')
        .update(assetFiles.join('|') || String(Date.now()))
        .digest('hex')
        .slice(0, 12);
      const version = `greedstreet-shell-${hash}`;
      const raw = fs.readFileSync(swPath, 'utf8');
      fs.writeFileSync(swPath, raw.replace(/__GREEDSTREET_SW_VERSION__/g, version), 'utf8');
    },
  };
}

export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [react(), swVersionInjectionPlugin()],
  resolve: {
    dedupe: ['react', 'react-dom'],
    alias: {
      '@greedstreet/shared': path.resolve(__dirname, '../../packages/shared/src'),
      '@greedstreet/game-engine': path.resolve(__dirname, '../../packages/game-engine/src'),
      '@greedstreet/rules-engine': path.resolve(__dirname, '../../packages/rules-engine/src'),
      '@greedstreet/ui-components': path.resolve(__dirname, '../../packages/ui-components/src'),
    },
  },
  server: {
    port: 3000,
    watch: { ignored: ['**/dist-ssr/**'] },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    commonjsOptions: {
      transformMixedEsModules: true,
    },
  },
});
