// Runs after `npm install`. Hosts like Hostinger's "Express" preset run only `npm install` and then start
// server.js, with no separate build step, so the site is built here on every deploy (fresh code, never a
// stale dist/). Skipped on Vercel, which runs `npm run build` itself, and when SKIP_INSTALL_BUILD=1
// (e.g. local development: `SKIP_INSTALL_BUILD=1 npm install`).
import { spawnSync } from 'node:child_process';

if (process.env.VERCEL || process.env.SKIP_INSTALL_BUILD === '1') process.exit(0);

const r = spawnSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'build'], { stdio: 'inherit' });
process.exit(r.status ?? 1);
