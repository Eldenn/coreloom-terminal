import { randomBytes } from 'node:crypto'
import logger from '@adonisjs/core/services/logger'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { type Place, PlaceError, UnknownSpace } from '@coreloom-terminal/spaces'
import { findWithTokens, type WithToken } from '#app/repositories/services/repositories'
import { Refusal } from '#app/shared/exceptions/refusal'
import Space, { type SpaceFailure, type SpaceState } from '#app/spaces/models/space'
import { CONFIG, CREDENTIALS, configFor, credentialsFor } from '#app/spaces/services/git-files'
import { branchFor, foldersFor } from '#app/spaces/services/names'
import { readUnpushed, type Unpushed } from '#app/spaces/services/read-unpushed'
import { failureOf } from '#app/spaces/services/space-failure'
import type User from '#app/users/models/user'
import env from '#start/env'

const MAX_RUNNING = 3
/** Below what a space lives without Terminal: nothing puts its pause off during a clone. */
const CLONE_TIMEOUT = 10 * 60_000
// ponytail: far more than one person uses. Pages when someone gets there.
const MAX_LISTED = 500
/** The states that hold memory, or are about to. A space is read before it is deleted. */
const HOLDS_MEMORY: SpaceState[] = ['creating', 'running', 'pausing', 'resuming', 'deleting']
/** Any number, as long as nothing else in Terminal locks on the same one. */
const LIMIT_LOCK = 5_100_001

type Changes = Partial<Pick<Space, 'state' | 'step' | 'failure' | 'placeId'>>

export function listSpaces(user: User): Promise<Space[]> {
  return Space.query()
    .where('userId', user.id)
    .preload('repositories', (repositories) => repositories.orderBy('id'))
    .orderBy('id', 'desc')
    .limit(MAX_LISTED)
}

/** How many spaces hold memory, and how many may. For everyone: they share one machine. */
export async function readRoom(
  client?: TransactionClientContract,
): Promise<{ taken: number; limit: number }> {
  const taken = await Space.query(client ? { client } : {})
    .select('id')
    .whereIn('state', HOLDS_MEMORY)
  return { taken: taken.length, limit: env.get('SPACES_RUNNING_MAX', MAX_RUNNING) }
}

export async function findSpace(user: User, id: number): Promise<Space> {
  const space = await Space.query()
    .where({ userId: user.id, id })
    .preload('repositories', (repositories) => repositories.orderBy('id'))
    .first()
  if (!space) throw new Refusal('not_found', 'This space does not exist')
  return space
}

/** Answers at once. The space says by itself what it is at, then whether it runs. */
export async function createSpace(
  place: Place,
  user: User,
  { name, repositoryIds }: { name: string; repositoryIds: number[] },
): Promise<Space> {
  const repositories = await findWithTokens(user, repositoryIds)
  const folders = foldersFor(repositories.map(({ repository }) => repository.address))
  const { id } = await db.transaction(async (trx) => {
    await requireRoom(trx)
    const space = await Space.create(
      {
        userId: user.id,
        name,
        branch: branchFor(name, randomBytes(3).toString('hex')),
        state: 'creating',
        step: 'image',
      },
      { client: trx },
    )
    await space.related('repositories').createMany(
      repositories.map(({ repository }, index) => ({
        repositoryId: repository.id,
        address: repository.address,
        folder: folders[index] ?? '',
        cloned: false,
      })),
    )
    await space.related('sessions').create({ tool: 'claude_code' })
    return space
  })
  const space = await findSpace(user, id)
  runBehind(space.id, () => setUp(place, user, space, repositories))
  return space
}

export async function pauseSpace(place: Place, user: User, id: number): Promise<Space> {
  const { placeId } = await findSpace(user, id)
  if (placeId === null || !(await change(id, ['running'], { state: 'pausing', failure: null }))) {
    throw busy()
  }
  runBehind(id, async () => {
    try {
      await place.pause(placeId)
      await change(id, ['pausing'], { state: 'paused' })
    } catch (error) {
      await goBack(id, 'pausing', 'running', error)
    }
  })
  return findSpace(user, id)
}

export async function resumeSpace(place: Place, user: User, id: number): Promise<Space> {
  const { placeId, repositories } = await findSpace(user, id)
  if (placeId === null) throw busy()
  // A token may have been replaced since.
  const ids = repositories.flatMap(({ repositoryId }) => repositoryId ?? [])
  const withTokens = await findWithTokens(user, ids)
  await takeRoom(id, 'paused', 'resuming')
  runBehind(id, async () => {
    try {
      await place.wake(placeId)
    } catch (error) {
      await goBack(id, 'resuming', 'paused', error)
      return
    }
    try {
      await place.writeFile(placeId, CREDENTIALS, credentialsFor(withTokens))
      await change(id, ['resuming'], { state: 'running' })
    } catch (error) {
      logger.error({ err: error, spaceId: id }, 'A space could not be resumed')
      await sleepAgain(place, { id, placeId }, 'resuming', failureOf(error))
    }
  })
  return findSpace(user, id)
}

/** Refuses when something was not pushed, unless people know and `discard` it. */
export async function removeSpace(
  place: Place,
  user: User,
  id: number,
  { discard = false }: { discard?: boolean | undefined },
): Promise<void> {
  const { state, placeId, repositories } = await findSpace(user, id)
  if (!['running', 'paused', 'failed', 'lost'].includes(state)) throw busy()
  // Nobody worked in one that failed.
  const isRead = placeId !== null && state !== 'failed' && !discard
  // Before reading: nobody can work in it meanwhile. Reading wakes it up, which takes room.
  if (isRead && state !== 'running') await takeRoom(id, state, 'deleting')
  else if (!(await change(id, [state], { state: 'deleting' }))) throw busy()
  if (isRead) {
    await refuseUnpushed(
      place,
      { id, placeId, state },
      repositories.filter(({ cloned }) => cloned).map(({ folder }) => folder),
    )
  }
  try {
    if (placeId !== null) await place.remove(placeId)
  } catch (error) {
    if (!(error instanceof UnknownSpace)) {
      const failure = failureOf(error)
      if (isRead) await putBack(place, { id, placeId, state }, failure)
      else await change(id, ['deleting'], { state, failure })
      throw refusalFor(error)
    }
  }
  await forget(id)
}

/** Once E2B has nothing left of it. When that fails, people can delete it again. */
async function forget(id: number): Promise<void> {
  try {
    await Space.query().where('id', id).delete()
  } catch (error) {
    await change(id, ['deleting'], { state: 'lost' })
    throw error
  }
}

/** Changes a space only from a state it is known to be in: two actions at once cannot mix. */
export async function change(
  id: number,
  from: readonly SpaceState[],
  changes: Changes,
  client?: TransactionClientContract,
): Promise<boolean> {
  const { placeId, ...rest } = changes
  const changed: unknown[] = await Space.query(client ? { client } : {})
    .where('id', id)
    .whereIn('state', [...from])
    // A query wants the names of the columns.
    .update(
      { ...rest, ...(placeId !== undefined && { place_id: placeId }), updated_at: new Date() },
      ['id'],
    )
  return changed.length > 0
}

async function setUp(
  place: Place,
  user: User,
  space: Space,
  withTokens: readonly WithToken[],
): Promise<void> {
  const { id, name, branch, repositories } = space
  let placeId: string | undefined
  try {
    await place.prepare((line) => logger.debug({ spaceId: id }, line))
    await change(id, ['creating'], { step: 'start' })
    placeId = (await place.create(name, { tag: branch })).id
    if (!(await change(id, ['creating'], { step: 'clone', placeId }))) {
      await tryToRemove(place, placeId)
      return
    }
    await place.writeFile(placeId, CONFIG, configFor(user))
    await place.writeFile(placeId, CREDENTIALS, credentialsFor(withTokens))
    for (const repository of repositories) {
      const { address, folder } = repository
      await place.run(
        placeId,
        `git clone --quiet '${address}.git' './${folder}' && git -C './${folder}' switch --quiet --create '${branch}'`,
        { timeout: CLONE_TIMEOUT },
      )
      await repository.merge({ cloned: true }).save()
    }
    await change(id, ['creating'], { state: 'running', step: null })
  } catch (error) {
    logger.error({ err: error, spaceId: id }, 'A space could not be made')
    await change(id, ['creating'], {
      state: 'failed',
      failure: failureOf(error),
      placeId: await removeUnfinished(place, { placeId: placeId ?? null, branch }),
    })
  }
}

/**
 * Nobody worked in it yet, and it holds memory. Returns the sandbox when it is still there. An answer
 * of E2B that was lost leaves one that only its tag tells: others share this E2B, so it must be the
 * exact one.
 */
export async function removeUnfinished(
  place: Place,
  { placeId, branch }: Pick<Space, 'placeId' | 'branch'>,
): Promise<string | null> {
  const left = placeId ?? (await findTagged(place, branch))
  return left === null || (await tryToRemove(place, left)) ? null : left
}

async function findTagged(place: Place, branch: string): Promise<string | null> {
  try {
    return (await place.list()).find(({ tag }) => tag === branch)?.id ?? null
  } catch (error) {
    logger.error({ err: error, branch }, 'What a space left in E2B could not be looked for')
    return null
  }
}

async function tryToRemove(place: Place, placeId: string): Promise<boolean> {
  try {
    await place.remove(placeId)
    return true
  } catch (error) {
    if (error instanceof UnknownSpace) return true
    logger.error({ err: error, placeId }, 'A space that is not used could not be removed')
    return false
  }
}

/** Puts the space back as it was when it refuses. One that is gone has nothing left to lose. */
async function refuseUnpushed(
  place: Place,
  space: { id: number; placeId: string; state: SpaceState },
  folders: readonly string[],
): Promise<void> {
  const { id, placeId, state } = space
  let unpushed: Unpushed | null
  try {
    unpushed = await readUnpushed(place, placeId, folders)
  } catch (error) {
    if (error instanceof UnknownSpace) return
    logger.warn({ err: error, spaceId: id }, 'What was not pushed could not be read')
    // E2B could not even wake it up.
    if (error instanceof PlaceError) {
      await change(id, ['deleting'], { state, failure: failureOf(error) })
      if (error.trouble !== 'no-memory') throw refusalFor(error)
    } else await putBack(place, space, null)
    throw new Refusal('space_unchecked', 'Terminal could not read what was not pushed', {
      cause: error,
    })
  }
  if (unpushed === null) return
  await putBack(place, space, null)
  throw new Refusal('space_unpushed', 'Some of the work was not pushed', { details: unpushed })
}

/** A space that was read, and is not deleted. */
async function putBack(
  place: Place,
  { id, placeId, state }: { id: number; placeId: string; state: SpaceState },
  failure: SpaceFailure | null,
): Promise<void> {
  if (state === 'running') await change(id, ['deleting'], { state, failure })
  else await sleepAgain(place, { id, placeId }, 'deleting', failure)
}

/** Pauses a space that was woken up for nothing. If it stays awake, its state says so. */
async function sleepAgain(
  place: Place,
  { id, placeId }: { id: number; placeId: string },
  from: SpaceState,
  failure: SpaceFailure | null,
): Promise<void> {
  let state: SpaceState = 'paused'
  try {
    await place.pause(placeId)
  } catch (error) {
    state = error instanceof UnknownSpace ? 'lost' : 'running'
    failure ??= state === 'running' ? failureOf(error) : null
    logger.error({ err: error, spaceId: id }, 'A space could not go back to sleep')
  }
  await change(id, [from], { state, failure })
}

async function takeRoom(id: number, from: SpaceState, to: SpaceState): Promise<void> {
  await db.transaction(async (trx) => {
    await requireRoom(trx)
    if (!(await change(id, [from], { state: to, failure: null }, trx))) throw busy()
  })
}

/** One creation at a time counts and takes its room, or two could take the last one. */
async function requireRoom(trx: TransactionClientContract): Promise<void> {
  await trx.rawQuery('SELECT pg_advisory_xact_lock(?)', [LIMIT_LOCK])
  const { taken, limit } = await readRoom(trx)
  if (taken >= limit) {
    throw new Refusal('spaces_limit', `${limit} spaces already run: pause one first`, {
      details: { limit },
    })
  }
}

async function goBack(id: number, from: SpaceState, to: SpaceState, error: unknown): Promise<void> {
  if (error instanceof UnknownSpace) {
    await change(id, [from], { state: 'lost' })
    return
  }
  logger.error({ err: error, spaceId: id }, `A space could not leave the state "${to}"`)
  await change(id, [from], { state: to, failure: failureOf(error) })
}

// ponytail: Terminal is one process on one's own machine, so no queue. The state is in the database,
// and `recoverSpaces` takes care of what a restart interrupts. A queue when several run together.
function runBehind(spaceId: number, work: () => Promise<void>): void {
  work().catch((error: unknown) => {
    logger.error({ err: error, spaceId }, 'The work on a space stopped')
  })
}

export function busy(): Refusal {
  return new Refusal('space_busy', 'This space cannot do that now')
}

export function refusalFor(error: unknown): unknown {
  if (!(error instanceof PlaceError)) return error
  return new Refusal('e2b_unavailable', 'E2B did not answer', { cause: error })
}
