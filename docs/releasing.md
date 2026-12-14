# Publishing to npm from GitHub

The `publish.yml` workflow publishes stable GitHub releases to npm using OpenID Connect. No npm token secret or local npm login is required for a configured trusted publisher. Validation uses Node.js 24, pnpm 12.18.0, and the pinned forgeds build. The final publish uses npm 12.2.2 for its OIDC support.

## One-time npm setup

Open the package's [npm access settings](https://www.npmjs.com/package/@0xdoublesharp/unsafe-math/access). In Trusted Publishers, select GitHub Actions and enter:

| Field | Value |
| :--- | :--- |
| Organization or user | `0xdoublesharp` |
| Repository | `unsafe-math` |
| Workflow filename | `publish.yml` |
| Environment | Leave blank |
| Allowed action | Enable `npm publish` |

Use the filename only, including `.yml`. The workflow lives at `.github/workflows/publish.yml` and uses GitHub-hosted Ubuntu runners. Save the configuration, then complete the first publish within two days. npm expires a new trusted publisher configuration if it has not published within that period. See [npm's trusted publishing documentation](https://docs.npmjs.com/trusted-publishers/).

## Future releases

1. Update `package.json`, the changelog, and affected documentation. Run `pnpm install --frozen-lockfile` and `pnpm validate`. Merge or push the validated source to `main`.
2. Create and push a stable `vX.Y.Z` tag matching the package version, then publish its GitHub release. Publishing the release triggers the npm workflow; pushing the tag alone does not.
3. The workflow checks the tag, source history, and packaged files; runs the full validation suite; packs the source; and publishes with provenance.
4. Its final step verifies the npm package's name and version, downloads its public tarball, and checks the archive integrity against the uploaded archive.

Draft releases, prereleases, forks, and manual runs from feature branches cannot publish through this workflow. Development CI does not publish.

The npm archive includes the [Lean proof sources and local checker](formal-verification.md). When a contract or proof changes, review the source correspondence and run `pnpm proof:lean` locally before tagging. Package validation checks that the archive contains the exact proof files. The hosted workflows do not install or run Lean.

## Manual publishing and recovery

To publish an unpublished stable tag manually, run the workflow from `main`. Replace `vX.Y.Z` with the release tag.

```sh
gh workflow run publish.yml --repo 0xdoublesharp/unsafe-math --ref main -f tag=vX.Y.Z
```

Manual publishing checks that the selected tag is in the history of `main` and that all packaged files on `main` still match that tag. npm will reject an already-published version.

If npm rejects authentication, verify the trusted publisher fields, direct-publishing permission, and configuration expiry. npm can accept an upload and process it before exposing it in the registry. Verification retries for registry processing and still requires an exact archive checksum and a successful public download.

If an upload was accepted but verification timed out, use a verification-only run instead of uploading again:

```sh
gh workflow run publish.yml --repo 0xdoublesharp/unsafe-math --ref main -f tag=v0.0.18 -f verify_only=true
```

The read-only verification job runs the current release helper from `main` in a separate checkout of the requested tag. It checks package identity and ancestry, packs the original files, and verifies the registry checksum and public download. This works even if the README or package version on `main` has changed. It has no publishing step or OIDC write permission.
