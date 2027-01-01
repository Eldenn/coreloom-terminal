import type { Place } from '@coreloom-terminal/spaces'

const TIMEOUT = 30_000
const MAX_LISTED = 20

export type Unpushed = {
  /** `changes`: files that were not committed. `commits`: on no branch of the platform. */
  repositories: { folder: string; changes: number; commits: number; stashes: number }[]
  /** What is in the space beside its repositories. */
  others: string[]
  /** Files that Git ignores, such as `app/.env.local`: no platform ever has them. */
  ignored: string[]
}

/** What deleting a space would lose. Null when everything is on the platforms. */
export async function readUnpushed(
  place: Pick<Place, 'run'>,
  placeId: string,
  folders: readonly string[],
): Promise<Unpushed | null> {
  const output = await place.run(placeId, commandFor(folders), { timeout: TIMEOUT })
  const lines = output.split('\n')
  const repositories = folders.map((folder, index) => {
    const [, changes, commits, stashes] = /^(\d+) (\d+) (\d+)$/.exec(lines[index] ?? '') ?? []
    if (stashes === undefined) throw new Error('Git did not answer as expected')
    return {
      folder,
      changes: Number(changes),
      commits: Number(commits),
      stashes: Number(stashes),
    }
  })
  const end = lines.indexOf('', folders.length)
  if (end === -1) throw new Error('Git did not answer as expected')
  const ignored = lines.slice(folders.length, end).slice(0, MAX_LISTED).map(pathOf)
  const touched = repositories.filter(
    ({ changes, commits, stashes }) => changes + commits + stashes > 0,
  )
  const others = lines
    .slice(end + 1)
    .filter((entry) => entry !== '' && !folders.includes(entry))
    .slice(0, MAX_LISTED)
  const isSafe = touched.length + others.length + ignored.length === 0
  return isSafe ? null : { repositories: touched, others, ignored }
}

/** Three numbers for each folder, the ignored files, an empty line, then what is in the space. */
function commandFor(folders: readonly string[]): string {
  return [
    LOOK,
    ...folders.map((folder) => `look '${folder}'`),
    `printf '%s\\n' "$ignored"`,
    'entries=$(ls -A) || exit 1',
    // Enough to fill the list once the repositories are left out.
    `printf '%s\\n' "$entries" | head -n ${folders.length + MAX_LISTED}`,
  ].join('\n')
}

/**
 * For any `sh`. Everything ends at the first Git that fails, instead of counting nothing. What the
 * space names itself is only ever a value: lines are split on their end alone, and never run.
 */
const LOOK = `set -f
IFS='
'
ignored=
listed=0
here=$(pwd -P) || exit 1
look() {
  worktrees=$(git -C "./$1" worktree list --porcelain) || exit 1
  heads=
  changes=0
  for line in $worktrees; do
    case $line in
      'worktree '*) count "\${line#worktree }" ;;
      # Zeros: no commit yet.
      'HEAD '*[!0]*) heads="$heads
\${line#HEAD }" ;;
      'HEAD '* | 'branch '* | detached | bare | locked* | prunable*) ;;
      # A folder whose name holds the end of a line.
      *) exit 1 ;;
    esac
  done
  commits=$(git -C "./$1" rev-list --count --branches $heads --not --remotes) || exit 1
  stashes=$(git -C "./$1" stash list) || exit 1
  set -- $stashes
  echo "$changes $commits $#"
}
count() {
  # Removed without telling Git: its commits still count, by its HEAD.
  [ -d "$1" ] || return 0
  status=$(git -C "$1" -c core.quotePath=false status --porcelain --ignored --untracked-files=normal) || exit 1
  for entry in $status; do
    case $entry in
      '!! '*/ | '!! '*/\\") ;;
      '!! '*)
        [ "$listed" -lt ${MAX_LISTED} ] || continue
        listed=$((listed + 1))
        ignored="$ignored\${entry#???}\t\${1#"$here"/}
" ;;
      *) changes=$((changes + 1)) ;;
    esac
  done
}`

/** From the file, which Git quotes when its name is unusual, and its worktree. */
function pathOf(line: string): string {
  const [file = '', ...worktree] = line.split('\t')
  const name = /^".*"$/.test(file) ? file.slice(1, -1).replace(/\\(["\\])/g, '$1') : file
  return `${worktree.join('\t')}/${name}`
}
