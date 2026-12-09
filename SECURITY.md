# Security

md-formatter promises that **no data leaves your browser**. The extension has no
network code, stores settings only in `chrome.storage.local`, and asks for no
website access until you grant a site yourself.

## Reporting a problem

Please report privately, not in a public issue: use GitHub's "Report a
vulnerability" button on the Security tab where it is enabled, or contact the
maintainer. Include a Markdown file that reproduces the problem.

## In scope

- Markdown that runs script, makes a network request, or hangs the tab.
- Any request the extension makes, or any data it writes outside `storage.local`.
- Ways for a web page to detect or drive the extension.

## How the guarantees are enforced

See the threat model in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#threat-model)
and the CI checks in `.github/workflows/ci.yml`.
