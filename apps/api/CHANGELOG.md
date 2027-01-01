# @coreloom-terminal/api

## 0.1.0

### Minor Changes

- 8134313: Add the repositories your spaces will work on, from GitHub or any GitLab: Terminal checks that the token can push, and explains how to create one limited to that repository.
- aa3ae74: Create spaces on your repositories, pause them to free their memory, and delete them: Terminal first says what was not pushed. It needs an E2B: set `E2B_API_KEY`, and `E2B_API_URL` and `E2B_SANDBOX_URL` when you host it yourself. `SPACES_RUNNING_MAX` limits how many run at once.

### Patch Changes

- 109e081: The lists of repositories and spaces stay right when something changed in another tab or an answer was lost. A space that is being deleted keeps its window open and still shows what will be lost, including the files that Git ignores. A new space takes 10 repositories at most, and the form says so.
- 109e081: Deleting a space is safer. Terminal now looks at every worktree, lists the files that Git ignores such as `.env.local`, and nobody can resume the space while it is being checked. A space shown as lost comes back when E2B has it again, a paused one no longer stays awake for nothing, and a creation that fails leaves nothing behind in E2B. To be checked, a paused space needs room among the ones that run.
