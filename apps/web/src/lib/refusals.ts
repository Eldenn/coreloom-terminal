import { type RefusalCode, RefusedError } from '@/lib/api'

/** Why the API refused. `unknown` when it did not say so, or did not answer. */
export function refusalOf(error: unknown): RefusalCode | 'unknown' {
  return error instanceof RefusedError ? error.code : 'unknown'
}
