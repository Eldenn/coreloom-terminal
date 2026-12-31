import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'

/**
 * To a browser, notes.coreloom.localhost and terminal.coreloom.localhost are the same site: the session
 * cookie would come along with a request made by a page of another app. Browsers always name the
 * origin of such a request; Coreloom Auth, which is not one, names none.
 */
export default class SameOriginMiddleware {
  handle({ request, response }: HttpContext, next: NextFn) {
    const origin = request.header('origin')
    const safe = request.method() === 'GET' || request.method() === 'HEAD'
    if (safe || origin === undefined || URL.parse(origin)?.host === request.header('host')) {
      return next()
    }
    return response.forbidden({ message: 'Only the pages of Terminal may ask for this' })
  }
}
