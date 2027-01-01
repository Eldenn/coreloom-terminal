# Coreloom Terminal

The place where your AI agents work. Each agent gets a space of its own on your machine, with its
repositories, its terminal and its tools. You see them all in one place, and take over any of them.

Part of [Coreloom](https://github.com/Eldenn/coreloom-hub).

**Status: a first trial.** It opens Claude Code in a space, and finds it again after the page was
closed. The app itself has started in `apps/api` and `apps/web`, with accounts and the repositories
that spaces will work on. It opens no space yet: see [what it will be](docs/spec.md) and
[what it will look like](docs/design/README.md).

## Try it

Needs Node 26.3.0, pnpm 11.5.2 (`mise install` brings both) and a local
[E2B](https://github.com/e2b-dev/runtime) that runs, such as the one of Coreloom UML.

```bash
pnpm install
cp .env.example .env    # then fill in the three values: the file says where they are
pnpm check:e2b          # tries everything on your E2B, with a space that it removes
pnpm trial              # http://localhost:4400
```

The first start builds the image of the spaces, with Claude Code in it: a few minutes. In a new space,
Claude Code asks you to sign in. Terminal never sees that account.

A space comes with what it takes to build and test Coreloom: Node, pnpm, Python, a C compiler, mise,
PostgreSQL 17 and the Chromium of Playwright. No database runs until someone starts one, without `sudo`:

```bash
initdb -D ~/pg -U me && pg_ctl -D ~/pg -o '-k /tmp' -l ~/pg.log start
```

A space holds 2 CPUs and 4 GB of memory while it runs. It pauses 15 minutes after Terminal stops, and
comes back as it was when you open it.

**Pause your spaces before you restart E2B or your machine.** A paused space comes back whole: files, memory
and programs. A space that was running is lost with its files, even if it had been paused before.

### Make room in E2B

The defaults of a local E2B are too small for a space. Change both before the first start: an image that
is already built keeps its disk.

- **Memory.** E2B keeps 4 GB aside for all its sandboxes, which is not enough for one space next to
  anything else. Set `HUGEPAGES=8192` (16 GB, for three spaces) in the `.env` of E2B, then run its
  `docker compose up -d` again. That memory is taken even when no space runs.
- **Disk.** A space gets 512 MB, too little to install the packages of a repository. The limit is in the
  database of E2B, and also applies to the images the other apps build on it. E2B takes up to five minutes
  to follow it:

  ```bash
  docker compose exec postgres psql -U postgres \
    -c "UPDATE public.default_limits SET disk_mb = 20480"
  ```

From a container, give the address of the machine in `E2B_API_URL` and `E2B_SANDBOX_URL`: E2B refuses
host names other than `localhost`.

## Develop

The app needs Docker for its database, and [Coreloom Auth](https://github.com/Eldenn/coreloom-auth) to
sign in. Coreloom Auth does not create the application of Terminal yet: until then, make it there by hand,
with `http://localhost:3335/auth/callback` as its redirect address.

```bash
pnpm db:up
cp apps/api/.env.example apps/api/.env    # then fill in the empty values
(cd apps/api && node ace migration:run)
pnpm dev                                  # http://localhost:5175
```

| Command | What it does |
| --- | --- |
| `pnpm lint`, `pnpm check-types`, `pnpm test`, `pnpm build` | The usual checks. The tests need tmux, git and `pnpm db:up` |
| `pnpm db:up` | PostgreSQL in Docker, on port 5435 |
| `pnpm build && pnpm test:e2e` | The trial and the app in a browser, on terminals of this machine instead of E2B, and with a stand-in for Coreloom Auth |
| `pnpm check:e2b` | The spaces, on your real E2B |
| `pnpm test:image` | Builds the image of the app and starts it twice on the same data |

## Release

Each pull request says what it changes for people, with `pnpm changeset`. From there, a "version
packages" pull request keeps itself up to date: merging it publishes the image and the release. See
[`.changeset`](.changeset/README.md).

## License

[MIT](LICENSE)
