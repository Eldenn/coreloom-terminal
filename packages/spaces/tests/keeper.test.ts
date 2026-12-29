import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { keepSpacesRunning } from '../src/keeper.ts'
import { type Place, UnknownSpace } from '../src/place.ts'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

test('keeps the running spaces, leaves the paused ones, and survives a failure', async () => {
  const kept: string[] = []
  const onError = vi.fn()
  const place: Pick<Place, 'list' | 'keepRunning'> = {
    list: async () => [
      { id: 'broken', name: '', state: 'running', createdAt: new Date() },
      { id: 'removed', name: '', state: 'running', createdAt: new Date() },
      { id: 'paused', name: '', state: 'paused', createdAt: new Date() },
      { id: 'fine', name: '', state: 'running', createdAt: new Date() },
    ],
    keepRunning: async (id) => {
      if (id === 'broken') throw new Error('no answer')
      if (id === 'removed') throw new UnknownSpace(id)
      kept.push(id)
    },
  }
  const stop = keepSpacesRunning(place, { every: 1_000, onError })
  await vi.advanceTimersByTimeAsync(2_000)
  stop()
  await vi.advanceTimersByTimeAsync(5_000)
  expect(kept).toEqual(['fine', 'fine'])
  expect(onError).toHaveBeenCalledTimes(2)
})
