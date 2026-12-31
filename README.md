# Coreloom Terminal

The place where your AI agents work. Each agent gets a space of its own on your machine, with its
repositories, its terminal and its tools. You see them all in one place, and take over any of them.

Part of [Coreloom](https://github.com/Eldenn/coreloom-hub).

**Status: a first trial.** It opens Claude Code in a space, and finds it again after the page was
closed. The app itself has started in `apps/api`, with accounts and no screen yet: see
[what it will be](docs/spec.md) and [what it will look like](docs/design/README.md).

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

A space holds 2 CPUs and 4 GB of memory while it runs. It pauses 15 minutes after Terminal stops, and
comes back as it was when you open it.

## Develop

| Command | What it does |
| --- | --- |
| `pnpm lint`, `pnpm check-types`, `pnpm test`, `pnpm build` | The usual checks. The tests need tmux and `pnpm db:up` |
| `pnpm db:up` | PostgreSQL in Docker, on port 5435 |
| `pnpm build && pnpm test:e2e` | The page in a browser, on terminals of this machine instead of E2B |
| `pnpm check:e2b` | The spaces, on your real E2B |

## License

[MIT](LICENSE)
