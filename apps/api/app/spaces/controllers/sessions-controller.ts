import type { HttpContext } from '@adonisjs/core/http'
import { SessionCollection } from '@adonisjs/session'
import { Refusal } from '#app/shared/exceptions/refusal'
import { WebSockets } from '#app/shared/http/web-sockets'
import { serializeSession } from '#app/spaces/serializers/session-serializer'
import {
  closeShell,
  findRunning,
  isStillRunning,
  listSessions,
  openShell,
  terminalOf,
} from '#app/spaces/services/sessions'
import { showTerminal } from '#app/spaces/services/show-terminal'
import { createSessionInput } from '#app/spaces/validators/sessions-input'

/** Each one holds a connection to E2B. */
const MAX_TERMINALS = 50

export default class SessionsController {
  async index({ auth, params, response }: HttpContext) {
    const sessions = await listSessions(auth.getUserOrFail(), params.id)
    return response.ok({ sessions: sessions.map(serializeSession) })
  }

  async store({ auth, params, request, response }: HttpContext) {
    await request.validateUsing(createSessionInput)
    const session = await openShell(auth.getUserOrFail(), params.id)
    return response.created({ session: serializeSession(session) })
  }

  async destroy({ auth, containerResolver, params, response }: HttpContext) {
    const place = await containerResolver.make('spaces.place')
    await closeShell(place, auth.getUserOrFail(), params.id, params.sessionId)
    return response.noContent()
  }

  /** The terminal itself, over a WebSocket. */
  async terminal(context: HttpContext) {
    const { auth, containerResolver, logger, params, request, response } = context
    const user = auth.getUserOrFail()
    const spaceId: number = params.id
    const { session, placeId } = await findRunning(user, spaceId, params.sessionId)
    const place = await containerResolver.make('spaces.place')
    const webSockets = await containerResolver.make(WebSockets)
    if (webSockets.size >= MAX_TERMINALS) {
      throw new Refusal('terminals_busy', 'Too many terminals are open')
    }
    const signedIn = await containerResolver.make(SessionCollection)
    const { sessionId } = context.session
    const { sessionKeyName } = auth.use('web')
    const isAccepted = webSockets.accept(request.request, (socket) =>
      showTerminal(socket, {
        attach: (watcher) => place.attach(placeId, terminalOf(session), watcher),
        async check() {
          const kept = await signedIn.get(sessionId)
          if (kept?.[sessionKeyName] !== user.id) return 'signed_out'
          return (await isStillRunning(spaceId, session.id)) ? null : 'stopped'
        },
        onError: (error) =>
          logger.error({ err: error, spaceId, sessionId: session.id }, 'A terminal was not shown'),
      }),
    )
    if (isAccepted) return
    response.header('Upgrade', 'websocket')
    return response.status(426).send({ message: 'A terminal is only shown over a WebSocket' })
  }
}
