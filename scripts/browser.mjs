import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

export async function launchBrowser() {
  const executablePath = process.env.CHROME_PATH || ['/usr/bin/chromium', '/usr/bin/google-chrome'].find(existsSync);
  return chromium.launch({ executablePath });
}

export async function serve(dist = 'dist') {
  const server = await preview({ build: { outDir: dist }, preview: { host: '127.0.0.1', port: 0, open: false } });
  return { url: 'http://127.0.0.1:' + server.httpServer.address().port, close: () => server.close() };
}
