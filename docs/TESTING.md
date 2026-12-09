# Testing

## Automated layers

| Layer | Run with | Covers |
|---|---|---|
| Unit | `npm test` | `node:test`. The renderer runs on a fake DOM (`test/helpers/fake-dom.js`) that has no `innerHTML`, so any HTML-string use fails. Files: guard, render, url, settings, themes, sites, popup, limits, security, checks. |
| Security corpus | in `npm test` and e2e | `test/fixtures/xss-corpus.md` (scripts, handlers, `javascript:` links, entities, SVG) and the link-safety table in `url.test.js` and `security.test.js`. The e2e run checks that nothing executed. |
| Contrast | `themes.test.js` | Recomputes WCAG ratios from `src/core/themes.js` for all 7 schemes, including code backgrounds. |
| Limits | `limits.test.js` | Files over 2 million characters are not parsed. Hostile input (deep or long quotes and lists, wide tables, emphasis runs, brackets, duplicate headings) and a seeded fuzz of repeated block shapes finish in under 2 s. |
| Static checks | `npm run build && npm run check` | `check-manifest` (exact permission allowlist, no `host_permissions`, versions match), `check-dist` (no network or HTML-string APIs in `dist/`), `check-fonts` (the fonts listed in `src/core/fonts.js` match `assets/fonts/SHA256SUMS`, and `dist/fonts` holds exactly those plus one licence per family). |
| End to end | `npm run test:e2e` | Playwright with its own Chromium, extension loaded, headless. Specs: `spike`, `render`, `settings`, `fonts`, `sites`, `viewer`, `popup`. `release-smoke` runs only on an unzipped release (`MDF_RELEASE_DIR`). |

The e2e fixtures (`test/e2e/fixtures.js`, `server.mjs`) add a network guard. Any request that is not to the local fixture server fails the test. The e2e build (`dist-e2e/`) adds `http://127.0.0.1/*` to `host_permissions`, so the fixture server is granted without a prompt. That build is never shipped: `check-manifest` refuses `host_permissions`.

Automation cannot cover: the real permission prompt, Brave, the toolbar, print preview, and reloading the extension from `chrome://extensions`. The manual list below covers these.

## Manual checklist

Run on Chrome and on Brave before each release, with the unzipped release build.

- [ ] Load unpacked shows no errors on the extensions page.
- [ ] "Allow access to file URLs" off: the settings page shows the hint, and a local `.md` stays plain text.
- [ ] File URLs on: a local `.md` renders.
- [ ] Open a fresh share link on a site not yet allowed. The toolbar icon is blue. The popup offers Allow and Render once.
- [ ] Render once: the tab renders; reload it and it is raw again.
- [ ] Allow from the popup: confirm the prompt; the tab reloads rendered. The popup now offers Remove.
- [ ] Allow `s3.example.com` in the settings. Open a fresh share link. It renders.
- [ ] Click Reload on the extension, then reopen the link. It still renders. (Automation cannot test this.)
- [ ] Remove the site in the settings. Reload the link. It is raw text.
- [ ] Each setting changes an open page: all 7 colour schemes and Match system, the system font and the 3 bundled fonts (Inter, Literata, Atkinson Hyperlegible Next), size, column width, full width, remote images.
- [ ] A remote image does not load while the toggle is off, and loads when it is on.
- [ ] Print preview looks right.
- [ ] Keyboard only on the settings page: every control can be reached and used, and the focus is visible.
- [ ] The viewer opens a file, takes a dropped file and takes pasted text.
- [ ] DevTools Network shows only the document (see [SIDELOADING.md](SIDELOADING.md)).
- [ ] Brave: repeat the render checks with Shields on and off.
