import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { atlasPlugin } from './scripts/atlas.mjs';
import { projectWorld } from './src/map/project.ts';

export default defineConfig({
  base: './',
  plugins: [react(), atlasPlugin(projectWorld)],
  build: { assetsInlineLimit: file => file.endsWith('.woff2') || undefined },
  server: { host: '0.0.0.0', port: 5173 },
  preview: { host: '0.0.0.0', port: 4173 },
});
