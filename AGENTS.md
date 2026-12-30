# AGENTS.md

How to work on Coreloom Terminal, for coding agents and people.

## What this is

The place where AI agents work. Each agent has a space: a small machine of its own, made by the E2B
that runs on the same computer. Claude Code comes first, then other agents. Terminal hosts them; it
has no model of its own.

Read `docs/spec.md` before building anything, and `docs/ux.md` before touching a screen. Developers
spend their day in this app: how it feels matters as much as what it does.

## Map

| Path | What | State |
| --- | --- | --- |
| `packages/spaces` | Makes the spaces and opens their terminals. Only `e2b.ts` knows about E2B | here |
| `docs/spec.md` | What the app must be: journey, data, states, security | here |
| `docs/ux.md` | How it must feel, with what to measure | here |
| `docs/design/` | The drawings of the screens | here |
| `apps/trial` | One page to try them, on one's own machine. The real app replaces it | here |

## Rules

- Write code, comments, messages and commits in English, whatever the conversation's language.
- Pin exact versions everywhere: no `latest`, `^` or `~`.
- TypeScript is `strict`: no `any`, no `@ts-ignore`, no `!`, and no `as` to silence the compiler.
- Use named exports, except where a framework requires a default one.
- Give every new string in English and French.
- Comment only to explain why.
- Build interfaces with [Coreloom UI](https://github.com/Eldenn/coreloom-ui), and change its components
  there first. Coreloom Crew has the same structure: start from what it does.
- A screen is done when it follows `docs/ux.md`: measured where it gives a time, used with the keyboard
  only, on a phone, in both themes and both languages.
- The terminal lives in tmux, inside the space. Terminal only shows it: nothing may be lost when a
  page, or Terminal itself, goes away.

## Security

- A terminal is a shell. `apps/trial` has no accounts: it listens on `127.0.0.1` only, and checks where
  each request comes from. Never relax one or the other.
- Other apps use the same E2B. Never touch a sandbox before `#own` said that it is one of ours.
- A space never reaches the network around the machine: keep `PRIVATE_NETWORKS` on each of them.
- E2B keeps the commands it runs in its logs. Never put a secret in a command.
- Terminal never asks for the account of an agent, nor reads it: people sign in inside the space, in the
  agent itself.
- Never commit a secret or a `.env` file, and never write a secret in a log.

## Git

- Work on a branch, one subject per pull request, and never push to `main`.
- Write Conventional Commits: `type(scope): summary`.
- Never rewrite pushed history.

## Before a pull request

The tests need tmux.

```bash
pnpm lint && pnpm check-types && pnpm test && pnpm build && pnpm test:e2e
```

When `packages/spaces` changes, also run `pnpm check:e2b` on a machine that runs E2B: CI cannot.
