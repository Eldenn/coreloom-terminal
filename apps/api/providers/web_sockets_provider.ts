import type { ApplicationService } from '@adonisjs/core/types'
import { WebSockets } from '#app/shared/http/web-sockets'

export default class WebSocketsProvider {
  readonly #app: ApplicationService

  constructor(app: ApplicationService) {
    this.#app = app
  }

  register() {
    this.#app.container.singleton(
      WebSockets,
      async (resolver) => new WebSockets(await resolver.make('logger')),
    )
  }

  async ready() {
    if (this.#app.getEnvironment() !== 'web') return
    const webSockets = await this.#app.container.make(WebSockets)
    webSockets.listen(await this.#app.container.make('server'))
    // Not in `shutdown`, which waits for the HTTP server, which waits for them.
    this.#app.terminating(() => webSockets.close())
  }
}
