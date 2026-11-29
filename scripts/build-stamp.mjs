// When this build began, for the version history's deploy time (Dashboard → What's new, api/_lib/deploys.ts).
//   node scripts/build-stamp.mjs start   before the build: keeps the note `npm install` wrote (package.json
//                                         "preinstall") when it is recent, else notes now
//   node scripts/build-stamp.mjs          after the build: writes dist/build-info.json { version, buildStartedAt, builtAt }
// Nothing secret goes in: only the version and two times.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const note = path.join(root, '.build-started');
const recent = () => {
  try { const at = Number(readFileSync(note, 'utf8')); return at > 0 && Date.now() - at < 2 * 3600_000 ? at : 0; } catch { return 0; }
};

if (process.argv[2] === 'start') {
  if (!recent()) writeFileSync(note, String(Date.now()));
} else {
  const { version } = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
  const started = recent() || Date.now();
  mkdirSync(path.join(root, 'dist'), { recursive: true });
  writeFileSync(path.join(root, 'dist', 'build-info.json'), JSON.stringify({ version, buildStartedAt: new Date(started).toISOString(), builtAt: new Date().toISOString() }) + '\n');
}
