import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import { Refusal } from '#app/shared/exceptions/refusal'

/** What these routes answer belongs to one person: no cache keeps it, refusals included. */
export default class SignedInMiddleware {
  async handle({ auth, response }: HttpContext, next: NextFn) {
    response.header('Cache-Control', 'private, no-store')
    if (!(await auth.check())) throw new Refusal('signed_out', 'Sign in first')
    return next()
  }
}
