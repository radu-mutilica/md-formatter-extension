// Prints the GitHub Release notes for a version: its CHANGELOG.md section plus
// install and verify steps. Fails if CHANGELOG.md has no section for it, so a
// release cannot go out with empty notes.
// Usage: node scripts/release-notes.mjs X.Y.Z [outfile]
import { readFile, writeFile } from 'node:fs/promises';

const version = process.argv[2]?.replace(/^v/, '');
if (!version || !/^\d+\.\d+\.\d+$/.test(version)) {
  console.error('usage: node scripts/release-notes.mjs X.Y.Z [outfile]');
  process.exit(2);
}

const changelog = await readFile('CHANGELOG.md', 'utf8');
// Matches "## 1.2.3 - date", "## 1.2.3" and "## [1.2.3] - date" (Keep a Changelog).
// A "## " line inside a fenced code block would end the section early; avoid one.
const lines = changelog.split(/\r?\n/);
const heading = new RegExp(`^## \\[?${version.replaceAll('.', '\\.')}\\]?(\\s|$)`);
const start = lines.findIndex((line) => heading.test(line));
if (start === -1) {
  console.error(`CHANGELOG.md has no "## ${version}" section`);
  process.exit(1);
}
let end = lines.findIndex((line, i) => i > start && line.startsWith('## '));
if (end === -1) end = lines.length;
const section = lines
  .slice(start + 1, end)
  .join('\n')
  .trim();
// GitHub drops unknown HTML tags such as <site>, losing words from the notes.
if (/<[a-z][^>]*>/i.test(section.replace(/`[^`]*`/g, ''))) {
  console.error(`CHANGELOG.md section ${version} has a raw HTML-like tag; put it in backticks`);
  process.exit(1);
}
if (!section) {
  console.error(`CHANGELOG.md section ${version} is empty`);
  process.exit(1);
}

const zip = `md-formatter-v${version}.zip`;
const notes = `${section}

## Install

1. Download \`${zip}\` and \`SHA256SUMS\` below.
2. Verify the zip, in the folder holding both files:
   - Linux: \`sha256sum -c SHA256SUMS\`
   - macOS: \`shasum -a 256 -c SHA256SUMS\`
   - Windows (PowerShell): \`(Get-FileHash ${zip}).Hash\` must equal the hash in \`SHA256SUMS\` (case does not matter).
3. Unzip into a folder you will keep, open \`chrome://extensions\` (or \`brave://extensions\`), turn on Developer mode, choose **Load unpacked** and pick the folder.

To update, replace the folder's contents with the new release and press Reload on the extensions page. Settings and allowed sites are kept.
`;

const out = process.argv[3];
if (out) await writeFile(out, notes);
else process.stdout.write(notes);
