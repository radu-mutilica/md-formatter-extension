# Architecture

This file records how the extension behaves in Chromium, and how each design
assumption was checked. The tests named here keep each statement true.

## Threat model

The file being rendered is untrusted: it may come from any allowed site or be
written to attack the renderer. The extension must not run its script, make a
network request on its behalf (other than opt-in remote images), hang the tab
indefinitely, leak the page address (`no-referrer`), or let a web page detect
or drive the extension. The defences:

- No network code at all. Extension pages have `connect-src 'none'`;
  `check-dist` rejects network and HTML-string APIs in `dist/`; every e2e test
  fails on any request that is not to the local fixture server.
- Markdown is lexed by `marked`, but its HTML renderer is never called. Tokens
  are turned into DOM nodes with `createElement` and `textContent`; raw HTML is
  shown as text, and links and images pass the allowlist in `src/core/url.js`.
- Website access is opt-in per origin (`optional_host_permissions`), and a
  guard runs before rendering: top frame only, a Markdown path, a plain-text
  document produced by the browser.
- Parsing is time-bounded (see Parse limits below).
- Fonts are web-accessible only with `use_dynamic_url`, so a page cannot probe
  for the extension.

## Browser behaviour (Chromium 159 via Playwright, 2026-12-09)

| Question | Result | Evidence |
|---|---|---|
| Does Chromium accept the strict extension-pages CSP with `connect-src 'none'`? | Yes. The extension loads, and `fetch` from the options page is blocked. | `test/e2e/spike.spec.js`: "extension loads with the strict extension-pages CSP" |
| Is `text/markdown; charset=utf-8` with `nosniff` shown inline or downloaded? | Inline, as a plain-text document (`document.contentType` is `text/markdown`). | "S3 presigned response ... renders inline" |
| Does a content script run on a `Content-Security-Policy: sandbox` response (opaque origin), as some S3-compatible stores send? | Yes. A dynamically registered script for the granted origin runs and can change the DOM. | same test |
| Does a static `file:///*.md` content script run? | Yes. For a `--load-extension` build the file-URL toggle is on; users of Load unpacked must enable "Allow access to file URLs". `document.contentType` for a local `.md` is `text/markdown`. | "static file:///*.md content script runs" |
| Do match patterns see the query string? | No. A static `http://127.0.0.1/*.md` pattern does not match `/plain.md?X-Amz-...`. So dynamic scripts match the whole granted origin and the guard decides. | "Chromium fact: static *.md patterns do not match URLs with a query" |
| Do dynamic registrations survive? | They survive a browser restart. The test cannot separate `persistAcrossSessions` from the `onStartup` re-sync, but persistence alone was confirmed by restarting with an empty `background.js`. In Playwright, `chrome.runtime.reload()` unloads a command-line-loaded extension, so reload/update could not be automated. The background worker re-syncs on `onInstalled` and `onStartup` regardless. Reload is a manual check in `docs/TESTING.md`. | "site registrations survive a browser restart" |
| Is the guard needed even on granted origins? | Yes. An HTML page at `/html-page.md` and a `text/plain` `.txt` are both left untouched. | "guard: text/plain .md renders; HTML at .md and plain .txt are left alone" |

## Implementation notes

- `syncRegistrations()` is serialised through a promise chain and updates the
  registration in place. Overlapping events (install, startup, several grants in
  a row) otherwise race: the second `registerContentScripts` fails with a
  duplicate id and the older origin list wins.
- The guard fails closed: if another extension adds a node to `<body>` before
  ours runs, the page is left as plain text.
- `check-dist.mjs` is a tripwire, not a proof: string-built names such as
  `globalThis['fet' + 'ch']` evade any grep. The e2e network guard, which every
  e2e test runs, is the enforcement.
- E2E runs headless (new headless loads extensions); `xvfb-run` is not needed.

## Toolbar popup

- A web page cannot ask for a permission, and nothing of md-formatter runs
  on a site that is not allowed, so the prompt can only follow a click on the
  extension. The popup is that click: `activeTab` gives it the current tab's
  address and the right to inject until the tab navigates.
- `permissions.request` runs inside the button's click handler. Chrome may
  close the popup while its prompt is open, so the popup first stores the tab
  id in `storage.session`, and the background worker reloads that tab after
  `permissions.onAdded` has re-registered the sites.
- Render once injects `content.js` with `scripting`. The content script's own
  guard makes it safe on any page. It claims the document
  (`data-mdf-claimed`) before its first `await`, so two injections at once
  render it only once, and the popup disables the button while it runs.
- `content.js` carries `content.css` as a string and adopts it as a
  constructed stylesheet only after the guard passes. Registering the CSS
  with the script would apply it to every page of an allowed site, where a
  page could set `data-mdf` and detect the extension from the rules. A
  constructed stylesheet also applies under a page CSP that forbids styles.
- The icon hint is a `declarativeContent` rule (`pathSuffix`, http(s) only)
  with a `SetIcon` image drawn on an `OffscreenCanvas` from the
  icon's SVG paths. `SetIcon` takes only image data. Chrome evaluates the rule;
  no URL reaches the extension. Verified on Chromium 159 that the rule installs;
  the icon itself can only be seen in a headed browser. The rule lists each
  suffix in lower and upper case only, so `.Md` gets no hint, although the
  popup and the page script accept it.

## Parse limits

marked runs synchronously in the page and is superlinear on some input, so
`src/core/parse.js` bounds it by time, not by predicting its cost. Repeated
reviews showed a grammar-following pre-scan never converges: each one found a
new shape (long list items, quoted items, block quotes followed by
lazy lines, tabbed fences).

- The lexer checks a deadline in `space()` (once per block), at every
  `blockTokens()` call, and every 256th per-line test inside `list()` (whose
  loop never calls back into the lexer; the six regex factories it uses are
  wrapped, and a rename in marked fails loudly). Past 750 ms the file stays
  plain text.
- GFM tables pad each row to the header width inside one call, so table
  cells are estimated before `table()` runs and capped at 500,000 per file.
- Inline text has its own 750 ms budget, and runs over 20,000 characters stay
  plain text. Inside one run, marked's emphasis and strikethrough tokenizers
  scan ahead for a closer at every opener without calling back, so their
  delimiter regexes are wrapped: once the deadline has passed they find
  nothing, and the remaining delimiters stay text.
- Nesting deep enough to overflow marked's recursion or a regex's stack
  (about 3,000 levels of `> ` or `1. `) is treated like any other limit.
- Heading ids are assigned in linear time (equal headings once took 63 s).
- `limits.test.js` holds every shape the reviews found plus a seeded fuzz of
  repeated block shapes. Large ordinary files (1.9 MB) parse in 170-570 ms.
- A fully safe bound would lex in a worker that can be terminated (for
  example an offscreen document). It is not done: it changes the
  architecture for a cost of about 2 s at most on hostile files.

## Fonts

| Question | Result | Evidence (`test/e2e/fonts.spec.js`) |
|---|---|---|
| Does the default make any font request? | No. With `font: system` nothing is registered and `document.fonts` stays empty. | "default system font makes no font request at all" |
| Do bundled fonts load from a content script via `FontFace`? | Yes, from the package, never from the network. | "a chosen bundled font loads from the extension package" |
| Do they load on a `Content-Security-Policy: sandbox` page (opaque origin)? | Yes. | "fonts also load on a CSP-sandboxed (S3-like) page" |
| Does `use_dynamic_url` work with `FontFace`? | Yes. `chrome.runtime.getURL` returns a per-session id URL, which Chromium maps to the package (seen as a second request to the real id). Without the flag, any page can load `chrome-extension://<id>/fonts/...` and so detect the extension; with it, that probe fails. The probe test fails if the flag is removed. Tested on the current Playwright Chromium only. Chrome ignored the flag before version 130 ([PSA: Dynamic URL support in Chrome 130](https://groups.google.com/a/chromium.org/g/chromium-extensions/c/Nr3QNKFv74c)): fonts would still load, but from the probe-able fixed URL, so `minimum_chrome_version` is 130. | "a web page cannot probe the fonts at their fixed extension URL" |

## Manual checks

- A real S3 presigned link in Brave (manual run). In Chromium 159 a fresh
  presigned `text/markdown` link (`Content-Security-Policy: sandbox`) rendered
  with the site allowed: title, table, blocked remote image, fonts and theme
  all correct, and only the bucket host was contacted.
