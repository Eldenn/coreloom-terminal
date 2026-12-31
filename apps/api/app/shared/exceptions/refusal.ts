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
} as const

export type RefusalCode = keyof typeof STATUS

/** Something Terminal will not do. The web app puts `code` into words, in the person's language. */
export class Refusal extends Exception {
  readonly reason: RefusalCode

  constructor(reason: RefusalCode, message: string, options?: ErrorOptions) {
    super(message, { ...options, status: STATUS[reason] })
    this.reason = reason
  }

  handle(error: this, { response }: HttpContext) {
    response.status(error.status).send({ code: error.reason, message: error.message })
  }
}
