// Verifies the bundled fonts: every face listed in src/core/fonts.js is a real
// woff2 matching assets/fonts/SHA256SUMS, nothing unlisted is bundled, the set
// stays within its size budget, and dist/fonts holds exactly the listed faces
// plus one OFL text per family.
// Usage: node scripts/check-fonts.mjs [dist]
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { BUNDLED_FONTS } from '../src/core/fonts.js';

const DIR = 'assets/fonts';
const dist = process.argv[2] ?? 'dist';
const BUDGET = 600 * 1024;
const errors = [];

const faces = Object.values(BUNDLED_FONTS).flatMap((f) => Object.values(f.faces));
const licenses = Object.values(BUNDLED_FONTS).map((f) => f.license);
if (new Set(licenses).size !== licenses.length) errors.push('two families share a licence file');

const sums = new Map(
  (await readFile(`${DIR}/SHA256SUMS`, 'utf8'))
    .trim()
    .split('\n')
    .map((line) => line.split(/\s+\*?/).reverse()),
);
let total = 0;
for (const face of faces) {
  const file = face.replace(/^fonts\//, '');
  const data = await readFile(`${DIR}/${file}`).catch(() => null);
  if (!data) {
    errors.push(`${face}: listed in fonts.js but missing`);
    continue;
  }
  total += data.length;
  if (data.subarray(0, 4).toString('latin1') !== 'wOF2') errors.push(`${file}: not woff2`);
  const hash = createHash('sha256').update(data).digest('hex');
  if (sums.get(file) !== hash) errors.push(`${file}: sha256 ${hash} not in SHA256SUMS`);
  sums.delete(file);
}
for (const extra of sums.keys()) errors.push(`${extra}: in SHA256SUMS but not in fonts.js`);
for (const file of await readdir(DIR)) {
  if (file.endsWith('.woff2') && !faces.includes(`fonts/${file}`)) {
    errors.push(`${DIR}/${file}: not listed in fonts.js`);
  }
}
for (const license of licenses) {
  const text = await readFile(`assets/${license}`, 'utf8').catch(() => '');
  if (!text.includes('SIL Open Font License')) errors.push(`${license}: missing or not the OFL`);
}
if (total > BUDGET) errors.push(`fonts total ${total} bytes, budget ${BUDGET}`);

const shipped = (await readdir(`${dist}/fonts`, { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile())
  .map((entry) => path.relative(dist, path.join(entry.parentPath, entry.name)));
const expected = [...faces, ...licenses];
for (const file of shipped) {
  if (!expected.includes(file)) errors.push(`${dist}/${file}: shipped but not listed`);
}
for (const file of expected) {
  if (!shipped.includes(file)) errors.push(`${dist}/${file}: listed but not shipped`);
}

if (errors.length) {
  console.error(`check-fonts:\n  - ${errors.join('\n  - ')}`);
  process.exit(1);
}
console.log(`check-fonts: ${faces.length} fonts ok (${Math.round(total / 1024)} KB)`);
