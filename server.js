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
  // Through a shell: on Windows npm is npm.cmd, which Node only starts via a shell. Fixed command, no input.
  const r = spawnSync('npm run build', { cwd: root, stdio: 'inherit', shell: true });
  if (r.status !== 0) {
    console.error('Build failed; the site cannot start.');
    process.exit(r.status || 1);
  }
}

// No top-level await: hosts that run Node behind LiteSpeed (Hostinger) load the entry file with require(),
// which cannot load a module that uses top-level await (ERR_REQUIRE_ASYNC_MODULE) and the site answers 503.
import('./server/index.mjs').catch((e) => {
  console.error('Server failed to start:', e?.stack || e);
  process.exit(1);
});
