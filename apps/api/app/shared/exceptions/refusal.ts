import { Exception } from '@adonisjs/core/exceptions'
import type { HttpContext } from '@adonisjs/core/http'

const STATUS = {
  signed_out: 401,
  not_found: 404,
  repository_known: 409,
  // From a platform. Never 401, which says that people left Terminal.
  token_refused: 422,
  token_forbidden: 422,
  repository_missing: 422,
  not_git: 422,
  platform_unreachable: 502,
  platform_busy: 503,
  space_busy: 409,
  // With the number in `details`.
  spaces_limit: 409,
  // With what was not pushed in `details`.
  space_unpushed: 409,
  space_unchecked: 409,
  e2b_unavailable: 502,
  spaces_unavailable: 503,
  // With the number in `details`.
  shells_limit: 409,
  // The one of the agent lives as long as its space.
  session_kept: 409,
  terminals_busy: 503,
} as const

export type RefusalCode = keyof typeof STATUS

/** Something Terminal will not do. The web app puts `code` into words, in the person's language. */
export class Refusal extends Exception {
  readonly reason: RefusalCode

  readonly details: object | undefined

  constructor(
    reason: RefusalCode,
    message: string,
    { details, ...options }: ErrorOptions & { details?: object } = {},
  ) {
    super(message, { ...options, status: STATUS[reason] })
    this.reason = reason
    this.details = details
  }

  handle(error: this, { response }: HttpContext) {
    const { status, reason: code, message, details } = error
    response.status(status).send({ code, message, ...(details && { details }) })
  }
}
