import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { gzipSync } from 'node:zlib';

const require = createRequire(import.meta.url);

export function atlasPlugin(project) {
  const id = 'virtual:atlas';
  let build;
  return {
    name: 'offline-atlas',
    configResolved(config) {
      build = config.command === 'build';
    },
    resolveId(source) {
      if (source === id) return '\0' + id;
    },
    transformIndexHtml(_, { bundle }) {
      const file = Object.values(bundle ?? {}).find(item => item.type === 'asset' && item.names.includes('atlas.bin'));
      if (file) return [{
        tag: 'link', injectTo: 'head-prepend',
        attrs: { rel: 'preload', as: 'fetch', href: './' + file.fileName, crossorigin: 'anonymous' },
      }];
    },
    load(source) {
      if (source !== '\0' + id) return;
      const read = path => {
        const file = require.resolve(path);
        this.addWatchFile(file);
        return readFileSync(file, 'utf8');
      };
      const countries = JSON.parse(read('../src/data/countries.json'));
      const flags = Object.fromEntries(countries.map(({ alpha2 }) => {
        const svg = read('flag-icons/flags/4x3/' + alpha2.toLowerCase() + '.svg');
        return [alpha2, svg.trim().replace(/>\s+</g, '><')];
      }));
      const { header, deltas } = project(JSON.parse(read('../src/assets/countries-110m.json')), countries, flags);
      if (deltas.some(n => n < -32768 || n > 32767)) throw new Error('Map delta exceeds Int16');
      const high = Buffer.from(deltas.map(n => n >> 8));
      const low = Buffer.from(deltas);
      const data = Buffer.concat([Buffer.from(JSON.stringify(header) + '\n'), high, low]);
      const sourceBytes = gzipSync(data, { level: 9 });
      if (!build) return `export default "data:application/octet-stream;base64,${sourceBytes.toString('base64')}"`;
      const file = this.emitFile({ type: 'asset', name: 'atlas.bin', source: sourceBytes });
      return `export default import.meta.ROLLUP_FILE_URL_${file}`;
    },
  };
}
