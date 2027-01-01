import { randomBytes } from 'node:crypto'
import logger from '@adonisjs/core/services/logger'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { type Place, PlaceError, UnknownSpace } from '@coreloom-terminal/spaces'
import { findWithTokens, type WithToken } from '#app/repositories/services/repositories'
import { Refusal } from '#app/shared/exceptions/refusal'
import Space, { type SpaceState } from '#app/spaces/models/space'
import { CONFIG, CREDENTIALS, configFor, credentialsFor } from '#app/spaces/services/git-files'
import { branchFor, foldersFor } from '#app/spaces/services/names'
import { readUnpushed } from '#app/spaces/services/read-unpushed'
import { failureOf } from '#app/spaces/services/space-failure'
import type User from '#app/users/models/user'
import env from '#start/env'

const MAX_RUNNING = 3
/** Below what a space lives without Terminal: nothing puts its pause off during a clone. */
const CLONE_TIMEOUT = 10 * 60_000
// ponytail: far more than one person uses. Pages when someone gets there.
const MAX_LISTED = 500
/** The states that hold memory, or are about to. */
const HOLDS_MEMORY: SpaceState[] = ['creating', 'running', 'pausing', 'resuming']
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
  await db.transaction(async (trx) => {
    await requireRoom(trx)
    if (!(await change(id, ['paused'], { state: 'resuming', failure: null }, trx))) throw busy()
  })
  runBehind(id, async () => {
    try {
      await place.wake(placeId)
      await place.writeFile(placeId, CREDENTIALS, credentialsFor(withTokens))
      await change(id, ['resuming'], { state: 'running' })
    } catch (error) {
      await goBack(id, 'resuming', 'paused', error)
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
  if (placeId !== null && (state === 'running' || state === 'paused') && !discard) {
    await refuseUnpushed(
      place,
      { id, placeId, state },
      repositories.filter(({ cloned }) => cloned).map(({ folder }) => folder),
    )
  }
  if (!(await change(id, [state], { state: 'deleting' }))) throw busy()
  try {
    if (placeId !== null) await place.remove(placeId)
  } catch (error) {
    if (!(error instanceof UnknownSpace)) {
      await change(id, ['deleting'], { state, failure: failureOf(error) })
      throw refusalFor(error)
    }
  }
  await Space.query().where('id', id).delete()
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
    placeId = (await place.create(name)).id
    await change(id, ['creating'], { step: 'clone', placeId })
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
    // Nobody worked in it yet, and it holds memory.
    const removed = placeId === undefined || (await tryToRemove(place, placeId))
    await change(id, ['creating'], {
      state: 'failed',
      failure: failureOf(error),
      ...(removed && { placeId: null }),
    })
  }
}

export async function tryToRemove(place: Place, placeId: string): Promise<boolean> {
  try {
    await place.remove(placeId)
    return true
  } catch (error) {
    if (error instanceof UnknownSpace) return true
    logger.error({ err: error, placeId }, 'A space that is not used could not be removed')
    return false
  }
}

async function refuseUnpushed(
  place: Place,
  { id, placeId, state }: { id: number; placeId: string; state: SpaceState },
  folders: readonly string[],
): Promise<void> {
  try {
    const unpushed = await readUnpushed(place, placeId, folders)
    if (unpushed === null) return
    throw new Refusal('space_unpushed', 'Some of the work was not pushed', { details: unpushed })
  } catch (error) {
    // Reading woke it up.
    if (state === 'paused') runBehind(id, () => place.pause(placeId))
    if (error instanceof Refusal || error instanceof UnknownSpace) throw error
    logger.warn({ err: error, spaceId: id }, 'What was not pushed could not be read')
    throw new Refusal('space_unchecked', 'Terminal could not read what was not pushed', {
      cause: error,
    })
  }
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

function busy(): Refusal {
  return new Refusal('space_busy', 'This space cannot do that now')
}

function refusalFor(error: unknown): unknown {
  if (!(error instanceof PlaceError)) return error
  return new Refusal('e2b_unavailable', 'E2B did not answer', { cause: error })
}
