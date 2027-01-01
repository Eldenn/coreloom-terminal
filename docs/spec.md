# Coreloom Terminal, first version

What the app must be. How it must feel is in [`ux.md`](ux.md), and what it looks like in
[`design/`](design/README.md). The issues say what is left to build. When an issue and this page
disagree, the issue is newer: follow it, and correct this page in the same pull request.

## What it is

The place where tools run: Claude Code first, a shell, later Codex. Each one gets a space, a small
virtual machine of its own on the person's computer, with its repositories and its terminal.
Terminal runs a tool without knowing what it does, and calls no model.

- **Local only.** The spaces are made by the E2B that runs on the same machine, which Coreloom UML
  uses too.
- **An app of the suite**, installed by Coreloom Hub. Coreloom Auth is required. Coreloom Crew and
  Coreloom UML are optional: without them, a space works with fewer tools.
- **Claude Code is not modified**, and people sign in inside it.

| App | Its part | With Terminal |
| --- | --- | --- |
| Coreloom Crew | Who does what: projects, tasks, orders | Gives the projects and tasks. Later, asks for spaces |
| Coreloom UML | How things are designed: rules, roles, skills | Gives the configuration of a space |
| Coreloom Agent, later | One's own agents: definition, memory, versions | Asks for spaces to run them in, and sends their states |

## The main journey

1. Choose a task or a project of Coreloom Crew. Without Crew, give the address of a repository.
2. Terminal asks once for a token limited to that repository.
3. Choose the tool and the configuration, then create the space.
4. Terminal clones the repositories, creates the branch and opens the tool. The first time, sign in to
   Claude Code in its own terminal.
5. Talk with it, or close the page: it goes on.
6. Read what changed. Claude Code pushes the branch and opens the pull request.
7. Delete the space. Terminal warns when something was not pushed.

## Projects and repositories

With Crew, Terminal shows the projects of Crew and never copies them. A project linked to GitHub or
GitLab gives its repository. A project without one opens an empty space. Choosing a task chooses its
project.

Terminal only keeps the repositories used so far, with their token. It never uses the token of Crew:
that one is made for issues, while the one of a space must push code, and the tool can read it. So it
is limited to its repositories.

An optional home repository can be cloned at the root of each space. The projects then go in `repos/`,
which git ignores there. A space on several projects starts at that root, a space on one starts in it.

## A space

- A virtual machine of E2B, for one tool: 2 CPUs and 4 GB of memory to start with.
- A full copy of each repository, on a branch of the space.
- It lives until someone deletes it. A pause frees the memory, and keeps the files and the programs.
- E2B stops a sandbox after an hour: Terminal pauses it briefly and starts it over before that.
- A running space ends with E2B, for example when the machine restarts, and its files are lost with it. A
  paused one comes back whole.
- 3 spaces run at once to start with, for everyone who uses this Terminal. `SPACES_RUNNING_MAX` changes it.

## Tools and their states

An adapter describes a tool by four things: how to install it, start it, resume it, and read its state.
Nothing else knows which tool runs.

Each tool has its own states. Each state belongs to one category: `working`, `needs-you`, `done` or
`failed`. The order of the list, the notifications and the other apps only look at the category. The
screen shows the state itself.

| State of Claude Code | Category | Hook |
| --- | --- | --- |
| Working | `working` | `UserPromptSubmit`, `PostToolUse` |
| Asks for a permission | `needs-you` | `PermissionRequest` |
| Has answered | `needs-you` | `Stop` |
| Limit reached, sign-in expired, failure | `failed` | `StopFailure`, with its reason |
| Closed | `done` | `SessionEnd` |

A shell is open or closed. A paused space shows "Paused", whatever its tool. Each signal carries a
growing number, so a late one never replaces a newer state.

## Configuration of a space

Either the default one, set once in the settings, or one of Coreloom UML from which people choose what
the space receives: rules, roles, skills, tools and workflows. A selection can be kept under a name.

- It goes in the space, never in the repository: Claude Code takes it from options at its start. So it
  never appears in a pull request.
- It completes the `AGENTS.md` and `CLAUDE.md` of the repository, which are still read.
- The space keeps the version it was made with, even when UML is stopped, and offers the newer one.
- A tool that would need a secret inside the space is shown, but cannot be chosen.

## How it is built

- `apps/api`: AdonisJS 7, Lucid, PostgreSQL. It also serves `apps/web`: Vite, React, TanStack and
  Coreloom UI. Same structure and conventions as
  [Coreloom Crew](https://github.com/Eldenn/coreloom-crew): start from it.
- `packages/spaces`: E2B, and tmux in each space. It is there already.
- The terminal is shown with xterm.js, over a WebSocket that checks the session and the origin.
- A relay between a space and the MCP servers of the other apps: it adds the key, so that no space
  holds one.

| Table | What it holds |
| --- | --- |
| `users` | Id at Coreloom Auth, name and email of the last sign-in |
| `web_sessions` | Who is signed in to Terminal, so that another app can sign them out |
| `repositories` | Platform, address, main branch, encrypted token |
| `spaces` | Name, state, branch, limits, linked task, copy and version of the configuration, hash of its token |
| `space_repositories` | The repositories of a space, and the project of Crew they come from |
| `sessions` | Tool, how to resume it, state, category, number of the last signal |
| `presets` | Selection kept under a name |
| `tool_links` | Linked app, address of its MCP server, encrypted key |
| `settings` | Limits, home repository, default configuration |

What a terminal shows never goes in the database: tmux keeps the end of it in the space.

## Security

A tool can be wrong, or be misled by what it reads. Its space limits the damage without relying on it.

| Secret | Where it is | What the tool sees |
| --- | --- | --- |
| Account of Claude Code | In the space, written by Claude Code itself | All of it: it needs it |
| Token of a repository | Encrypted in the database, sent to the spaces on that repository | All of it, to push |
| Keys of Crew and UML | Encrypted in the database, never sent | Nothing |
| Token of the space | Made and revoked with it | All of it, but it only works for that space |

- A space reaches the internet, never the network around the machine.
- E2B keeps the commands it runs in its logs: no secret in a command.
- The token of a repository goes in a file of the space, and only answers for the address of that
  repository.
- Terminal marks its sandboxes, and never touches those of UML.
- Permissions of Claude Code: ask as usual, or its automatic mode. The mode without any check is not
  offered.

## Not in the first version

Driving agents from Crew, Codex, the API for other apps, the preview of the app being developed, editing
code by hand, and several people on one installation.

## Done when

- [ ] A pull request of Coreloom Crew is made entirely from a space, its PostgreSQL tests included.
- [ ] Three spaces work on the same repository without getting in each other's way.
- [ ] Closing the page interrupts nothing, and another browser finds the same screen.
- [ ] After a restart of the machine, each space finds its files and its conversation again.
- [ ] Claude Code reads and updates a task of Crew, and its key is nowhere in the space.
- [ ] Two spaces on one project run with two configurations, and neither appears in a pull request.
- [ ] A space reaches neither the machine nor the network around it.
- [ ] Every rule of [`ux.md`](ux.md) holds.
