Closes #

## What

## Checklist

- [ ] No new permission or web-accessible resource (or justified below)
- [ ] No forbidden API (network, `innerHTML`, `eval`, `storage.sync`)
- [ ] DOM writes use `createElement`/`textContent`, never HTML strings
- [ ] Stored settings are read through `normalizeSettings`
- [ ] Tests added for the new behaviour
- [ ] Docs and `CHANGELOG.md` updated
- [ ] Dependency changes justified below
