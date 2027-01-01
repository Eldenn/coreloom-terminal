import logger from '@adonisjs/core/services/logger'
import { keepSpacesRunning, type Place, type Space as Sandbox } from '@coreloom-terminal/spaces'
import Space from '#app/spaces/models/space'
import { change, removeUnfinished } from '#app/spaces/services/spaces'

const MINUTE = 60_000

/** Follows the spaces for as long as Terminal runs. Returns how to stop. */
export function watchSpaces(place: Place, onError: (error: unknown) => void): () => void {
  return keepSpacesRunning(
    { list: () => syncSpaces(place), keepRunning: (id) => place.keepRunning(id) },
    { every: MINUTE, onError },
  )
}

/** What Terminal was doing when it stopped will not end by itself. */
export async function recoverSpaces(place: Place): Promise<void> {
  const interrupted = await Space.query()
    .whereIn('state', ['creating', 'pausing', 'resuming', 'deleting'])
    .orderBy('id')
  for (const { id, state, placeId, branch } of interrupted) {
    if (state === 'creating') {
      await change(id, ['creating'], {
        state: 'failed',
        failure: 'interrupted',
        placeId: await removeUnfinished(place, { placeId, branch }),
      })
    } else {
      // `syncSpaces` then sees whether it is paused. Without a sandbox, there was only a failure.
      await change(id, [state], placeId === null ? { state: 'failed' } : { state: 'running' })
    }
  }
}

/**
 * E2B pauses a space by itself when Terminal was stopped for long, and may lose one. One that was
 * lost may only have been missing from an answer.
 */
export async function syncSpaces(place: Pick<Place, 'list' | 'pause'>): Promise<Sandbox[]> {
  // Before asking E2B: a space made in between would look lost.
  const known = await Space.query().whereIn('state', ['running', 'paused', 'lost']).orderBy('id')
  if (known.length === 0) return []
  const sandboxes = new Map((await place.list()).map((sandbox) => [sandbox.id, sandbox]))
  const running: Sandbox[] = []
  for (const { id, state, placeId } of known) {
    const sandbox = placeId === null ? undefined : sandboxes.get(placeId)
    if (sandbox === undefined) {
      if (state !== 'lost') await change(id, [state], { state: 'lost' })
    } else if (state === 'paused' && sandbox.state === 'running') {
      await pauseAgain(place, id, sandbox.id)
    } else {
      if (state !== sandbox.state) await change(id, [state], { state: sandbox.state })
      if (sandbox.state === 'running') running.push(sandbox)
    }
  }
  return running
}

/** It holds memory that nobody counts. Left alone when someone resumes it meanwhile. */
async function pauseAgain(place: Pick<Place, 'pause'>, id: number, placeId: string): Promise<void> {
  if (!(await change(id, ['paused'], { state: 'pausing' }))) return
  try {
    await place.pause(placeId)
  } catch (error) {
    // The next round tries again.
    logger.error({ err: error, spaceId: id }, 'A space that woke up could not be paused')
  }
  await change(id, ['pausing'], { state: 'paused' })
}
