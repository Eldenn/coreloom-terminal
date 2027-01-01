import db from '@adonisjs/lucid/services/db'
import { endCommand, type Place, type Terminal, UnknownSpace } from '@coreloom-terminal/spaces'
import { Refusal } from '#app/shared/exceptions/refusal'
import Session, { type Tool } from '#app/spaces/models/session'
import Space from '#app/spaces/models/space'
import { busy, findSpace, refusalFor } from '#app/spaces/services/spaces'
import type User from '#app/users/models/user'

const MAX_SHELLS = 8
const END_TIMEOUT = 10_000

export async function listSessions(user: User, spaceId: number): Promise<Session[]> {
  const space = await findSpace(user, spaceId)
  return Session.query()
    .where('spaceId', space.id)
    .orderBy('id')
    .limit(MAX_SHELLS + 1)
}

export async function openShell(user: User, spaceId: number): Promise<Session> {
  return db.transaction(async (trx) => {
    // One at a time, or two could take the last place.
    const space = await Space.query({ client: trx })
      .where({ userId: user.id, id: spaceId })
      .forUpdate()
      .first()
    if (!space) throw new Refusal('not_found', 'This space does not exist')
    if (space.state !== 'running') throw busy()
    const shells = await Session.query({ client: trx })
      .select('id')
      .where({ spaceId, tool: 'shell' })
    if (shells.length >= MAX_SHELLS) {
      throw new Refusal('shells_limit', `A space has ${MAX_SHELLS} shells at most`, {
        details: { limit: MAX_SHELLS },
      })
    }
    return Session.create({ spaceId, tool: 'shell' }, { client: trx })
  })
}

export async function closeShell(
  place: Place,
  user: User,
  spaceId: number,
  id: number,
): Promise<void> {
  const { session, placeId } = await findRunning(user, spaceId, id)
  if (session.tool !== 'shell') {
    throw new Refusal('session_kept', 'The agent is there for as long as its space')
  }
  try {
    await place.run(placeId, endCommand(terminalOf(session).name), { timeout: END_TIMEOUT })
  } catch (error) {
    // Its shells went with it.
    if (!(error instanceof UnknownSpace)) throw refusalFor(error)
  }
  await session.delete()
}

/** A session whose space is awake, and where that space is. */
export async function findRunning(
  user: User,
  spaceId: number,
  id: number,
): Promise<{ session: Session; placeId: string }> {
  const { state, placeId } = await findSpace(user, spaceId)
  const session = await Session.query().where({ spaceId, id }).first()
  if (!session) throw new Refusal('not_found', 'This terminal does not exist')
  if (state !== 'running' || placeId === null) throw busy()
  return { session, placeId }
}

export async function isStillRunning(spaceId: number, id: number): Promise<boolean> {
  const session = await Session.query()
    .select('id')
    .where({ spaceId, id })
    .whereIn('spaceId', Space.query().select('id').where({ id: spaceId, state: 'running' }))
    .first()
  return session !== null
}

export function terminalOf({ id, tool }: { id: number; tool: Tool }): Terminal {
  return tool === 'claude_code' ? { name: 'agent', program: 'claude' } : { name: `shell-${id}` }
}
