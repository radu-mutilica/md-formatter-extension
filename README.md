# md-formatter

A small Chrome and Brave extension that shows raw Markdown files (`.md`, `.markdown`) as readable, themed pages.
It is not in a store: you install it unpacked from a release zip. It needs Chrome or Brave 130 or newer.

## Privacy

Nothing leaves your browser. The extension has no network code. CI checks the built files for network APIs, and the end-to-end tests fail on any page request that is not to their local test server.

Permissions in `manifest.json`, and why:

| Permission | Why |
|---|---|
| `storage` | Keeps your settings in `chrome.storage.local`. |
| `scripting` | Registers the page script for the sites you allow, and renders a tab when you ask from the toolbar. |
| `activeTab` | When you click the toolbar icon, lets the popup see the current tab's address and render it. Nothing is read from a tab you did not click on. |
| `declarativeContent` | Turns the toolbar icon blue on pages whose address looks like a Markdown file (ends in `.md`, `.markdown`, `.mdown` or `.mkd`). Chrome does the matching; the extension never sees the address. |
| optional `https://*/*` and `http://*/*` | Never granted at install. The browser asks per site, when you press Allow in the toolbar popup or on the settings page. |
| web-accessible `fonts/*.woff2` | Lets the page you read load the bundled fonts. It uses `use_dynamic_url`, so other web pages cannot probe for the extension. |

Local files are covered by a fixed content script for `file:///*`. It does nothing unless the page is a plain-text file whose name ends in `.md`, `.markdown`, `.mdown`, `.mkd` or an ending you added in the settings (for example `txt`). It needs the "Allow access to file URLs" switch in the browser. On allowed websites, links ending in `.md`, `.markdown`, `.mdown` or `.mkd` are rendered.

Not requested: `host_permissions`, `tabs`, `webRequest`, `webNavigation`, `downloads`, `externally_connectable`, `storage.sync`.

- Settings stay in `storage.local`. They never sync to your Google account.
- Images from the web are off by default. A remote image would tell its server that you opened the file.
- Raw HTML in a file is never run. It is shown as text.
- Extension pages have a strict CSP with `connect-src 'none'`.

See [SECURITY.md](SECURITY.md) and the threat model in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#threat-model).

## Download

Get the latest version from the [Releases page](../../releases/latest). Each release has two files:

- `md-formatter-vX.Y.Z.zip`, the extension;
- `SHA256SUMS`, its checksum.

Verify the zip before you install it, in the folder holding both files:

| System | Command |
|---|---|
| Linux | `sha256sum -c SHA256SUMS` |
| macOS | `shasum -a 256 -c SHA256SUMS` |
| Windows (PowerShell) | `(Get-FileHash md-formatter-vX.Y.Z.zip).Hash` must equal the hash in `SHA256SUMS` (case does not matter). |

With the GitHub CLI, from a clone of this repository: `gh release download`.

## Install

1. Download and verify the zip (see above).
2. Unzip it into a folder you will keep. The browser reads the extension from there.
3. Open `chrome://extensions` (Chrome) or `brave://extensions` (Brave).
4. Turn on Developer mode, choose Load unpacked, and pick the folder.
5. For local files: open Details for md-formatter and turn on "Allow access to file URLs".
6. For files on a website: open a `.md` link. The toolbar icon turns blue. Click it and press **Allow** (the browser asks you to confirm, then the page reloads rendered), or **Render once** for just this tab. Sites can also be added under Websites in the settings.

More detail, including updating: [docs/SIDELOADING.md](docs/SIDELOADING.md).

## Use

- Local files: open a `.md` or `.markdown` file in a tab with a `file://` address. For `.txt` or other endings, add them under File types in the settings first.
- Allowed sites: open a link to a `.md` file on a site you allowed. Presigned S3 links with a query string work.
- Viewer: for files the browser downloads instead of showing, open the settings page and choose "Open a file". Then open, drop or paste Markdown. The file is read in the tab and goes nowhere else.
- Toolbar popup: allow the current site, render the current tab once, remove a site, or open the settings or the viewer.
- Settings (from the popup, changes apply to open pages at once):
  - Colour scheme: 7 schemes (GitHub Light, Solarized Light, Solarized Dark, Dracula, Monokai, Nord, One Dark) or "Match system" (the default). Match system uses GitHub Light by day and Dracula at night.
  - Font: system sans-serif, Inter, Literata (serif) or Atkinson Hyperlegible Next. Code uses JetBrains Mono when a bundled font is chosen, otherwise the system monospace font.
  - Size: 14 to 24 px.
  - Column width: 50 to 140 characters, or the full window width.
  - Load images from the web: off by default.

## Limitations

- No syntax highlighting in code blocks.
- Files over 2 million characters stay as plain text. The viewer refuses such files; pasted text that long is shown as plain text.
- Parsing is time-limited so a hostile file cannot freeze the tab. If the block structure takes over 0.75 s to parse, or tables would hold over 500,000 cells, the whole file stays plain text. A paragraph over 20,000 characters, or inline text past a further 0.75 s, stays plain text.
- Very deeply nested Markdown is cut off at 64 levels and shown as text. If rendering fails, the plain text stays.
- Raw HTML in Markdown shows as text.
- Unpacked extensions do not update themselves. See [docs/SIDELOADING.md](docs/SIDELOADING.md).
- A server that forces a download (`Content-Disposition: attachment`) gives the extension nothing to render. Use the viewer.
- Chrome and Brave may show a warning about developer-mode extensions.
- If you press Reload for the extension in `chrome://extensions`, the allowed sites are registered again automatically.
- The page script sees text the browser already decoded. A `text/markdown` file without a charset may show wrong characters.

## Development

You need Node 24 (see `.nvmrc`).

```sh
npm ci --ignore-scripts
npx playwright install chromium
npm run build         # writes dist/
npm test              # unit tests
npm run test:e2e      # builds dist-e2e and runs Playwright
npm run lint          # Biome
npm run check         # check-manifest, check-dist, check-fonts
npm run package       # release zip and SHA256SUMS in release/
node scripts/screenshots.mjs   # needs npm run build:e2e first
```

| Path | Contents |
|---|---|
| `manifest.json` | The extension manifest. |
| `src/content.js` | Page script: guard, parse, render, live settings. |
| `src/background.js` | Service worker: re-registers allowed sites, installs the icon hint, reloads a tab after a grant from the popup. |
| `src/popup.js` | Toolbar popup: allow this site, render once, remove. |
| `src/options.js`, `src/viewer.js` | Settings page and viewer page. |
| `src/core/` | Guard, parser wrapper, renderer, URL rules, settings, themes, fonts, sites. |
| `src/ui/`, `src/pages/`, `src/styles/` | Mounting, HTML pages, CSS. |
| `assets/` | Icons and bundled fonts with licences. |
| `scripts/` | Build, static checks, screenshots, git hook. |
| `test/unit/`, `test/e2e/`, `test/fixtures/` | Tests and Markdown fixtures. |
| `docs/` | Architecture, sideloading, testing, releasing. |

## Licence

MIT, see [LICENSE](LICENSE). The bundled fonts are under the SIL Open Font License 1.1. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
