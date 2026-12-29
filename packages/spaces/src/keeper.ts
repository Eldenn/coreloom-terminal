import { type Place, UnknownSpace } from './place.ts'

/** Keeps every running space running, for as long as Terminal does. Returns how to stop. */
export function keepSpacesRunning(
  place: Pick<Place, 'list' | 'keepRunning'>,
  { every, onError }: { every: number; onError: (error: unknown) => void },
): () => void {
  let isBusy = false
  const timer = setInterval(async () => {
    if (isBusy) return
    isBusy = true
    try {
      const running = (await place.list()).filter(({ state }) => state === 'running')
      for (const { id } of running) {
        await place.keepRunning(id).catch((error: unknown) => {
          if (!(error instanceof UnknownSpace)) onError(error)
        })
      }
    } catch (error) {
      onError(error)
    } finally {
      isBusy = false
    }
  }, every)
  return () => clearInterval(timer)
}
