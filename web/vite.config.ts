import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const WEB_BUILD_ID = `ap_${Date.now()}`;
const CLOUD_SERVER_OVERRIDE = (
  process.env.VITE_CLOUD_SERVER_URL ||
  process.env.VITE_API_BASE_URL ||
  (process.env.NETLIFY === 'true' ? 'https://auraparty-app.onrender.com' : '')
)
  .trim()
  .replace(/\/+$/, '');

function writeBuildMetaPlugin() {
  let outDir = 'dist';
  return {
    name: 'auraparty-build-meta',
    configResolved(config: any) {
      outDir = config.build.outDir || 'dist';
    },
    closeBundle() {
      const target = path.resolve(outDir, 'build-meta.json');
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(
        target,
        JSON.stringify({ webBuildId: WEB_BUILD_ID, builtAt: new Date().toISOString() }, null, 2)
      );
    },
  };
}

export default defineConfig({
  plugins: [react(), writeBuildMetaPlugin()],
  define: {
    __AURAPARTY_BUILD_ID__: JSON.stringify(WEB_BUILD_ID),
    __AURAPARTY_CLOUD_SERVER__: JSON.stringify(CLOUD_SERVER_OVERRIDE),
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
      '/health': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
      '/embed': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
      '/ws': {
        target: 'ws://localhost:4000',
        ws: true,
      },
    },
  },
});
