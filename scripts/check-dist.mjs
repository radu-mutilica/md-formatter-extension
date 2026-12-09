// A tripwire over the built extension: fails on network APIs, HTML-string
// sinks, dynamic code, and remote URLs in CSS. The extension CSP does not cover
// content scripts or their CSS, so this catches mistakes early; the e2e network
// guard (test/e2e/fixtures.js) is what proves no request leaves the machine.
// Usage: node scripts/check-dist.mjs [dist]
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';

const dir = process.argv[2] ?? 'dist';

const FORBIDDEN_JS = [
  /\bfetch\b/,
  /\bXMLHttpRequest\b/,
  /\bWebSocket\b/,
  /\bWebTransport\b/,
  /\bRTCPeerConnection\b/,
  /\bsendBeacon\b/,
  /\bEventSource\b/,
  /\bimportScripts\b/,
  /\bimport\s*\(/,
  /\bnew\s+Image\b/,
  // (no `.src =` rule: marked assigns a `src` field internally; the e2e
  // network guard catches image requests instead)
  /\beval\s*\(/,
  /\bnew\s+Function\b/,
  /\.innerHTML\b/,
  /\.outerHTML\b/,
  /\binsertAdjacentHTML\b/,
  /\bdocument\.write/,
  /\bstorage\.sync\b/,
  /\bonMessage(External)?\b/,
];
// CSS may only reference data: URLs (fonts are added from JS via FontFace).
const FORBIDDEN_CSS = [/@import\b/i, /url\(\s*(?!['"]?data:)/i];
const ALLOWED_EXT = new Set(['.js', '.css', '.html', '.json', '.png', '.woff2', '.txt', '.md']);
const MAX_TOTAL_BYTES = 1_000_000;

async function* walk(d) {
  for (const entry of await readdir(d, { withFileTypes: true })) {
    const p = path.join(d, entry.name);
    if (entry.isDirectory()) yield* walk(p);
    else yield p;
  }
}

/** Strips comments so license headers and explanations do not trip the rules. */
function stripComments(source, ext) {
  const block = source.replace(/\/\*[\s\S]*?\*\//g, ' ');
  return ext === '.css' ? block : block.replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
}

const errors = [];
let total = 0;
for await (const file of walk(dir)) {
  total += (await stat(file)).size;
  const ext = path.extname(file);
  if (!ALLOWED_EXT.has(ext)) errors.push(`${file}: unexpected file type`);
  const rules =
    ext === '.css' ? FORBIDDEN_CSS : ext === '.js' || ext === '.html' ? FORBIDDEN_JS : [];
  if (rules.length === 0) continue;
  // Whole-file matching, so a call split across lines is still caught.
  const source = stripComments(await readFile(file, 'utf8'), ext);
  for (const re of rules) {
    const match = source.match(re);
    if (match) {
      const line = source.slice(0, match.index).split('\n').length;
      errors.push(`${file}:${line}: forbidden ${re}`);
    }
  }
}
if (total > MAX_TOTAL_BYTES) errors.push(`dist is ${total} bytes, budget ${MAX_TOTAL_BYTES}`);

if (errors.length) {
  console.error(`check-dist: ${dir}\n  ${errors.join('\n  ')}`);
  process.exit(1);
}
console.log(`check-dist: ${dir} ok (${total} bytes)`);
