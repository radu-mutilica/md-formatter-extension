# Releasing

Releases are tags. Versions follow SemVer.

1. In a PR, set the new version in `package.json` and in `manifest.json`. `npm run check` runs `check-manifest`, which fails if they differ.
2. In the same PR, update `CHANGELOG.md`.
3. Run the checks locally: `npm run lint`, `npm test`, `npm run build`, `npm run check`, `npm run test:e2e`. Run the manual list in [TESTING.md](TESTING.md) on Chrome and Brave.
4. Merge the PR.
5. Tag the merge commit and push the tag:

   ```sh
   git tag vX.Y.Z
   git push origin vX.Y.Z
   ```

The release workflow (`.github/workflows/release.yml`) then, in a read-only job:

- checks that the tagged commit is on `main` and that the tag equals the `package.json` and `manifest.json` versions,
- runs all checks and the e2e tests,
- builds a deterministic zip with `scripts/package.mjs`, plus `SHA256SUMS`, from the same `dist/` it checked,
- loads the unzipped release in Chromium and checks it carries `LICENSE.txt` and `THIRD_PARTY_NOTICES.txt`.

The ancestor-of-`main` check stops accidents, not someone with push rights: they can push a tag on any commit and also edit the workflow. A tag ruleset restricting who can create `v*` tags closes that gap where rulesets are available.

A second job, the only one allowed to write, downloads those files and publishes the GitHub Release. Its notes come from `scripts/release-notes.mjs`: the version's `CHANGELOG.md` section plus install and verify steps. The build fails if that section is missing.

Re-running the workflow after the release is published fails: `gh release create` refuses an existing release. To redo a release, delete it (and the tag if the commit changes) first, or release a new version.

`package.mjs` and the workflow refuse a manifest that contains `host_permissions`.

Users verify the zip with `SHA256SUMS` (see Download in the README). Build-provenance attestation is not set up; GitHub offers it only for public repositories, or private ones on GitHub Enterprise Cloud.
