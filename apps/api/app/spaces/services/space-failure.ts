import { CommandFailed, PlaceError } from '@coreloom-terminal/spaces'
import type { SpaceFailure } from '#app/spaces/models/space'

const PLACE = {
  unreachable: 'e2b_unreachable',
  'key-refused': 'e2b_key_refused',
  'no-memory': 'no_memory',
} as const
/** What Git says without a token that works. */
const REFUSED = /authentication failed|could not read (username|password)|error: 40[13]/i

export function failureOf(error: unknown): SpaceFailure {
  if (error instanceof PlaceError) return PLACE[error.trouble]
  if (error instanceof CommandFailed) {
    return REFUSED.test(error.output) ? 'token_refused' : 'clone_failed'
  }
  return 'unexpected'
}
