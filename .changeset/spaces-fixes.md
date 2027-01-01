---
"@coreloom-terminal/api": patch
---

Deleting a space is safer. Terminal now looks at every worktree, lists the files that Git ignores such as `.env.local`, and nobody can resume the space while it is being checked. A space shown as lost comes back when E2B has it again, a paused one no longer stays awake for nothing, and a creation that fails leaves nothing behind in E2B. To be checked, a paused space needs room among the ones that run.
