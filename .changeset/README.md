# Changesets

Coreloom Terminal is released as a whole, under one version: the one of `@coreloom-terminal/api`. Every pull request
adds a file here that says what changes for the people who use it, whichever part it touches:

```bash
pnpm changeset
```

Choose `patch` for a fix, `minor` for something new, `major` when people have something to do. When
nothing changes for them (documentation, CI, tests), add an empty one:

```bash
pnpm changeset add --empty
```

Then everything happens in `.github/workflows/release.yml`, on each push to `main`:

1. While changesets are pending, it opens or updates the "version packages" pull request, which raises
   the version and writes `apps/api/CHANGELOG.md`.
2. Merging that pull request is the release: the whole CI runs, the image is published, then the tag
   and the release. The files that Coreloom Hub installs come with #16.

A release that failed starts again with "Run workflow" on `main`, or with the next push.
