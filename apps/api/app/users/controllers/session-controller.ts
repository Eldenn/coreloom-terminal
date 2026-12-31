import type { HttpContext } from '@adonisjs/core/http'

export default class SessionController {
  /** Who is signed in. A visitor is an answer like another, not an error. */
  async show({ auth, response }: HttpContext) {
    await auth.check()
    const { user } = auth
    response.header('Cache-Control', 'private, no-store')
    return response.ok({ user: user ? { id: user.id, name: user.name, email: user.email } : null })
  }
}
