/**
 * `npm test`: bundles tests/*.test.ts with esbuild and runs them with Node's test runner,
 * against the file store in a fresh temporary folder (no database, no emails, no meetings).
 */
import { build } from 'esbuild';
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
// Built inside node_modules/.cache so the bundled tests find the project's packages (the store stays in a temp folder).
const cache = path.join(root, 'node_modules', '.cache');
mkdirSync(cache, { recursive: true });
const work = mkdtempSync(path.join(cache, 'portfolio-test-'));
const store = mkdtempSync(path.join(tmpdir(), 'portfolio-store-'));
const tests = readdirSync(path.join(root, 'tests')).filter(f => f.endsWith('.test.ts'));
try {
  await build({
    entryPoints: tests.map(f => path.join(root, 'tests', f)), outdir: path.join(work, 'out'), bundle: true, platform: 'node',
    format: 'esm', target: 'node20', packages: 'external', outExtension: { '.js': '.mjs' }, logLevel: 'warning',
    // Tests that import dashboard code reach images (src/profile.jpg …): they are not needed in Node
    loader: { '.jpg': 'empty', '.jpeg': 'empty', '.png': 'empty', '.webp': 'empty', '.svg': 'empty', '.css': 'empty' },
  });
  const files = readdirSync(path.join(work, 'out')).filter(f => f.endsWith('.mjs')).map(f => path.join(work, 'out', f));
  const env = { ...process.env, DB_DRIVER: 'file', LOCAL_STORE_DIR: store, TEST_COPY: '1', SITE_URL: '' };
  delete env.DATABASE_URL; delete env.BLOB_READ_WRITE_TOKEN;
  const r = spawnSync(process.execPath, ['--test', '--test-concurrency=1', ...files], { stdio: 'inherit', env, cwd: root });
  process.exitCode = r.status ?? 1;
} finally {
  rmSync(work, { recursive: true, force: true });
  rmSync(store, { recursive: true, force: true });
}
