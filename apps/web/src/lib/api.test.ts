import { expect, test } from 'vitest'
import { RefusedError, unpushedIn } from './api'

const refused = (details: unknown) =>
  unpushedIn(new RefusedError('/api/spaces/1', { code: 'space_unpushed', details }))

test('reads the files that Git ignores', () => {
  const details = { repositories: [], others: [], ignored: ['app/.env.local'] }
  expect(refused(details)).toEqual(details)
})

test('reads what was not pushed without them', () => {
  const details = { repositories: [], others: ['notes.md'] }
  expect(refused(details)).toEqual({ ...details, ignored: [] })
})
