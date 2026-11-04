// Compiles the /api handlers (TypeScript, written for Vercel) into plain Node modules for server/index.mjs.
// Run with: npm run build:server   (npm run build:hostinger builds the site and this together)
import { build } from 'esbuild';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const entries = readdirSync(path.join(root, 'api')).filter(f => f.endsWith('.ts')).map(f => path.join(root, 'api', f));

await build({
  entryPoints: entries,
  outdir: path.join(root, 'server', 'build', 'api'),
  outExtension: { '.js': '.mjs' },
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node20',
  splitting: true, // one shared copy of api/_lib (same store and cache for every handler)
  chunkNames: 'chunks/[name]-[hash]',
  packages: 'external', // npm packages (e.g. @vercel/blob) load from node_modules at run time
  sourcemap: true,
  logLevel: 'info',
});
