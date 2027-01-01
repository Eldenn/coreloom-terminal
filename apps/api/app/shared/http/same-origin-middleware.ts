import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'

/**
 * To a browser, notes.coreloom.localhost and terminal.coreloom.localhost are the same site: the session
 * cookie would come along with a request made by a page of another app. Browsers always name the
 * origin of such a request; Coreloom Auth, which is not one, names none. A WebSocket is a GET that no
 * rule of the browser holds back: it always has to name its origin.
 */
export default class SameOriginMiddleware {
  handle({ request, response }: HttpContext, next: NextFn) {
    const origin = request.header('origin')
    const upgrades = request.header('upgrade') !== undefined
    const safe = !upgrades && (request.method() === 'GET' || request.method() === 'HEAD')
    const isOurs =
      origin === undefined ? !upgrades : URL.parse(origin)?.host === request.header('host')
    if (safe || isOurs) {
      return next()
    }
    return response.forbidden({ message: 'Only the pages of Terminal may ask for this' })
  }
}
