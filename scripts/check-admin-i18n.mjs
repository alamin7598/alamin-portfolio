// Fails when a t('…') / t("…") / t(`…`) in the dashboard has no Bangla in src/admin/i18n/*.ts.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const walk = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? (f === 'i18n' ? [] : walk(p)) : /\.tsx?$/.test(f) && f !== 'i18n.tsx' ? [p] : []; });
const files = walk('src/admin');
const used = new Map();
const re = /\bt\(\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1\s*[,)]/g;
for (const f of files) {
  const src = readFileSync(f, 'utf8');
  for (const m of src.matchAll(re)) {
    if (m[1] === '`' && m[2].includes('${')) { console.error(`${f}: template literal with \${} in t(): ${m[2]}`); process.exitCode = 1; continue; }
    const key = m[2].replace(/\\(['"`\\])/g, '$1');
    if (!used.has(key)) used.set(key, f);
  }
}
const dict = new Set();
for (const f of readdirSync('src/admin/i18n').filter(f => f.startsWith('bn-'))) {
  const src = readFileSync(join('src/admin/i18n', f), 'utf8');
  for (const m of src.matchAll(/^\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1\s*:/gm)) dict.add(m[2].replace(/\\(['"`\\])/g, '$1'));
}
const missing = [...used].filter(([k]) => !dict.has(k));
for (const [k, f] of missing) console.error(`missing Bangla: "${k}"  (${f})`);
console.log(`${used.size} strings, ${missing.length} missing`);
if (missing.length) process.exitCode = 1;
