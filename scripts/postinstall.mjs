// Runs after `npm install`. Hosts like Hostinger's "Express" preset run only `npm install` and then start
// server.js, with no separate build step, so the site is built here on every deploy (fresh code, never a
// stale dist/). Skipped on Vercel, which runs `npm run build` itself, and when SKIP_INSTALL_BUILD=1
// (e.g. local development: `SKIP_INSTALL_BUILD=1 npm install`).
import { spawnSync } from 'node:child_process';

if (process.env.VERCEL || process.env.SKIP_INSTALL_BUILD === '1') process.exit(0);

// Through a shell: on Windows npm is npm.cmd, which Node only starts via a shell. Fixed command, no input.
const r = spawnSync('npm run build', { stdio: 'inherit', shell: true });
process.exit(r.status ?? 1);
