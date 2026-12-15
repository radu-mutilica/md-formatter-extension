# Changelog

All notable changes are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions follow [Semantic Versioning](https://semver.org/).

## 0.3.0 - 2026-12-15

### Added

- File types. Under **File types** in the settings you can add endings such as `txt`, and every plain-text file with that ending is rendered as Markdown, on local files and on allowed sites. Removing a type brings back the plain text. The toolbar icon turns blue on those addresses too.
- The `.md`, `.markdown`, `.mdown` and `.mkd` endings are always on, as before.

### Changed

- No new permissions. The local-file script now matches every local file and acts only on plain-text pages whose name is on the list, so `.mdown` and `.mkd` files open rendered too. Local files still need "Allow access to file URLs".

## 0.2.1 - 2026-12-09

### Fixed

- Rendering from the popup twice in quick succession, or while the page script was still starting, could show the document twice.
- One long paragraph of unclosed emphasis could freeze a tab for several seconds. It now stops after the inline time budget.
- Very deeply nested quotes or lists no longer break the viewer; they stay plain text, as in the page.
- The viewer's Paste text button now shows and hides the text box.
- Pages on an allowed site that are not Markdown files can no longer detect the extension through its stylesheet.
- When two files are opened quickly in the viewer, the last one opened is shown.

### Changed

- The settings page uses a generic example site (`s3.example.com`).
- Release notes list the changes and how to verify the download.

## 0.2.0 - 2026-12-09

### Added

- Toolbar popup. On a Markdown file from a site you have not allowed, it offers **Allow** for that site (the browser asks, then the tab reloads rendered) and **Render once** (this tab only). On allowed sites it offers **Render** for tabs opened earlier, and **Remove**. It also links to the settings and the viewer.
- The toolbar icon turns blue on pages whose address ends in `.md`, `.markdown`, `.mdown` or `.mkd`. Chrome matches the address; the extension does not see it.

### Changed

- New permissions `activeTab` and `declarativeContent`. Neither shows an install warning. Clicking the toolbar icon now opens the popup instead of the settings.

## 0.1.0 - 2026-12-09

### Added

- Safe Markdown renderer built on the `marked` lexer. It builds the page with DOM calls only and shows raw HTML as text. It supports GFM tables, task lists and strikethrough. Unsafe link schemes are shown as text.
- Rendering of local `.md` and `.markdown` files, and of `.md` files on sites the user allows, including presigned links with a query string.
- Settings page, opened from the toolbar icon: 7 colour schemes plus Match system, font, size, column width and full width. Changes apply to open pages at once.
- Bundled fonts (Inter, Literata, Atkinson Hyperlegible Next, JetBrains Mono) under the SIL OFL 1.1, loaded only when chosen.
- Per-site access from the settings page, using optional host permissions. Allowed sites are registered again after a reload or restart.
- Viewer page to open, drop or paste a Markdown file, for files the browser downloads.
- Remote images are off by default, with a setting to turn them on.
- Strict CSP for extension pages, and CI checks for permissions, network code and font files.
- Unit tests, a security corpus, contrast tests and Playwright end-to-end tests with a network guard.
- Documentation: README, sideloading, testing, releasing and third-party notices.
