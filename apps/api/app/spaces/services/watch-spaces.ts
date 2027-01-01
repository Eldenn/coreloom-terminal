import { keepSpacesRunning, type Place, type Space as Sandbox } from '@coreloom-terminal/spaces'
import Space from '#app/spaces/models/space'
import { change, tryToRemove } from '#app/spaces/services/spaces'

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
  for (const { id, state, placeId } of interrupted) {
    if (state === 'creating') {
      const removed = placeId === null || (await tryToRemove(place, placeId))
      await change(id, ['creating'], {
        state: 'failed',
        failure: 'interrupted',
        ...(removed && { placeId: null }),
      })
    } else {
      // `syncSpaces` then sees whether it is paused. Without a sandbox, there was only a failure.
      await change(id, [state], placeId === null ? { state: 'failed' } : { state: 'running' })
    }
  }
}

/** E2B pauses a space by itself when Terminal was stopped for long, and may lose one. */
export async function syncSpaces(place: Pick<Place, 'list'>): Promise<Sandbox[]> {
  // Before asking E2B: a space made in between would look lost.
  const known = await Space.query().whereIn('state', ['running', 'paused']).orderBy('id')
  if (known.length === 0) return []
  const sandboxes = new Map((await place.list()).map((sandbox) => [sandbox.id, sandbox]))
  const running: Sandbox[] = []
  for (const { id, state, placeId } of known) {
    const sandbox = placeId === null ? undefined : sandboxes.get(placeId)
    if (sandbox === undefined) await change(id, [state], { state: 'lost' })
    else if (state === 'running' && sandbox.state === 'paused') {
      await change(id, ['running'], { state: 'paused' })
    } else if (state === 'running') running.push(sandbox)
  }
  return running
}
