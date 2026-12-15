// Fails if the shipped manifest asks for more than the plan allows. Every
// security-relevant key is compared exactly, so widening any of them needs a
// deliberate edit here that a reviewer will see.
// Usage: node scripts/check-manifest.mjs [path/to/manifest.json]

import { readFile } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';

const ALLOWED_KEYS = new Set([
  'manifest_version',
  'name',
  'version',
  'description',
  'icons',
  'minimum_chrome_version',
  'permissions',
  'optional_host_permissions',
  'background',
  'action',
  'options_ui',
  'content_scripts',
  'web_accessible_resources',
  'content_security_policy',
]);

const EXPECTED = {
  manifest_version: 3,
  // use_dynamic_url (fonts cannot be probed by web pages) works from Chrome 130.
  minimum_chrome_version: '130',
  permissions: ['activeTab', 'declarativeContent', 'scripting', 'storage'],
  optional_host_permissions: ['http://*/*', 'https://*/*'],
  background: { service_worker: 'background.js' },
  // The popup is the page that receives activeTab when the icon is clicked.
  action: {
    default_title: 'md-formatter',
    default_popup: 'popup.html',
    default_icon: { 16: 'icons/icon-16.png', 32: 'icons/icon-32.png' },
  },
  content_scripts: [
    {
      // Every local file: the script decides by file name (and the settings) whether
      // to act, and does nothing for a page that is not a plain-text document.
      matches: ['file:///*'],
      js: ['content.js'],
      run_at: 'document_idle',
    },
  ],
  web_accessible_resources: [
    {
      resources: ['fonts/*.woff2'],
      matches: ['file:///*', 'http://*/*', 'https://*/*'],
      use_dynamic_url: true,
    },
  ],
  content_security_policy: {
    extension_pages:
      "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src data:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  },
};

const file = process.argv[2] ?? 'dist/manifest.json';
const manifest = JSON.parse(await readFile(file, 'utf8'));
const pkg = JSON.parse(await readFile('package.json', 'utf8'));
const errors = [];
const sorted = (a) => (Array.isArray(a) ? [...a].sort() : a);

for (const key of Object.keys(manifest)) {
  if (!ALLOWED_KEYS.has(key)) errors.push(`unexpected key ${key}`);
}
for (const [key, expected] of Object.entries(EXPECTED)) {
  const actual = key.endsWith('permissions') ? sorted(manifest[key]) : manifest[key];
  if (!isDeepStrictEqual(actual, expected)) {
    errors.push(
      `${key} must be exactly ${JSON.stringify(expected)}, got ${JSON.stringify(manifest[key])}`,
    );
  }
}
if (manifest.version !== pkg.version) {
  errors.push(`version ${manifest.version} != package.json ${pkg.version}`);
}

if (errors.length) {
  console.error(`check-manifest: ${file}\n  - ${errors.join('\n  - ')}`);
  process.exit(1);
}
console.log(`check-manifest: ${file} ok`);
