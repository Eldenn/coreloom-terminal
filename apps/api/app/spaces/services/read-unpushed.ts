import type { Place } from '@coreloom-terminal/spaces'

const TIMEOUT = 30_000
const MAX_LISTED = 20

export type Unpushed = {
  /** `changes`: files that were not committed. `commits`: on no branch of the platform. */
  repositories: { folder: string; changes: number; commits: number; stashes: number }[]
  /** What is in the space beside its repositories. */
  others: string[]
}

/** What deleting a space would lose. Null when everything is on the platforms. */
export async function readUnpushed(
  place: Pick<Place, 'run'>,
  placeId: string,
  folders: readonly string[],
): Promise<Unpushed | null> {
  const output = await place.run(placeId, [...folders.map(count), 'ls -A'].join(' && '), {
    timeout: TIMEOUT,
  })
  const lines = output.split('\n').filter((line) => line !== '')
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
  const touched = repositories.filter(
    ({ changes, commits, stashes }) => changes + commits + stashes > 0,
  )
  const others = lines
    .slice(folders.length)
    .filter((entry) => !folders.includes(entry))
    .slice(0, MAX_LISTED)
  return touched.length + others.length > 0 ? { repositories: touched, others } : null
}

/** Three numbers. A Git that fails stops there, instead of counting nothing. */
function count(folder: string): string {
  const git = `git -C './${folder}'`
  return [
    `changes=$(${git} status --porcelain)`,
    // HEAD may be on no branch, or on nothing in an empty repository.
    `commits=$(${git} rev-list --count --branches $(${git} rev-parse --quiet --verify HEAD) --not --remotes)`,
    `stashes=$(${git} stash list)`,
    `echo "$(printf %s "$changes" | grep -c '') $commits $(printf %s "$stashes" | grep -c '')"`,
  ].join(' && ')
}
