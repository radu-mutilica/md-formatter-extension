// Builds the unpacked extension into dist/ (or dist-e2e/ with --e2e).
// Output is unminified on purpose so the release zip stays auditable.
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { BUNDLED_FONTS } from '../src/core/fonts.js';

const e2e = process.argv.includes('--e2e');
const outdir = e2e ? 'dist-e2e' : 'dist';

await rm(outdir, { recursive: true, force: true });
await mkdir(outdir, { recursive: true });

await build({
  entryPoints: [
    'src/content.js',
    'src/background.js',
    'src/options.js',
    'src/viewer.js',
    'src/popup.js',
  ],
  outdir,
  bundle: true,
  format: 'iife',
  target: 'chrome130',
  minify: false,
  legalComments: 'inline',
  charset: 'utf8',
  loader: { '.css': 'text' }, // content.js adds content.css itself, after its guard
  logLevel: 'warning',
});

const manifest = JSON.parse(await readFile('manifest.json', 'utf8'));
if (e2e) {
  // Test-only build: pre-grants the local fixture server so e2e runs exercise
  // the same dynamic-registration path as a user-granted site, without the
  // permission prompt. package.mjs refuses to ship any host_permissions.
  manifest.host_permissions = ['http://127.0.0.1/*'];
}
await writeFile(`${outdir}/manifest.json`, `${JSON.stringify(manifest, null, 2)}\n`);

await cp('src/pages', outdir, { recursive: true });
await cp('src/styles', outdir, { recursive: true });
await cp('assets/icons', `${outdir}/icons`, {
  recursive: true,
  filter: (path) => !path.endsWith('.svg'), // only the PNGs the manifest names
});
// Only the listed faces, each family with its OFL text (the OFL requires it).
for (const { faces, license } of Object.values(BUNDLED_FONTS)) {
  for (const file of [...Object.values(faces), license])
    await cp(`assets/${file}`, `${outdir}/${file}`);
}

// The release zip carries its licences: ours and the third-party notices.
await cp('LICENSE', `${outdir}/LICENSE.txt`);
await cp('THIRD_PARTY_NOTICES.md', `${outdir}/THIRD_PARTY_NOTICES.txt`);

console.log(`built ${outdir}/`);
