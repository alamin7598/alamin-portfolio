// Entry file for hosts that start one file directly (Hostinger "Express" preset: Entry file = server.js).
// The build normally runs after `npm install` (scripts/postinstall.mjs). If it is still missing,
// build once here, then start the real server (server/index.mjs).
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const built = existsSync(path.join(root, 'dist', 'index.html')) && existsSync(path.join(root, 'server', 'build', 'api', 'site.mjs'));

if (!built) {
  console.log('No build found: running "npm run build" first…');
  const r = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'build'], { cwd: root, stdio: 'inherit' });
  if (r.status !== 0) {
    console.error('Build failed; the site cannot start.');
    process.exit(r.status || 1);
  }
}

await import('./server/index.mjs');
