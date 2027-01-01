import type { ApplicationService } from '@adonisjs/core/types'
import { E2bPlace, type Place } from '@coreloom-terminal/spaces'
import env from '#start/env'

declare module '@adonisjs/core/types' {
  interface ContainerBindings {
    'spaces.place': Place
  }
}

/** Where the spaces run, and what follows them for as long as Terminal does. */
export default class SpacesProvider {
  readonly #app: ApplicationService
  #stop: (() => void) | undefined

  constructor(app: ApplicationService) {
    this.#app = app
  }

  register() {
    this.#app.container.singleton('spaces.place', async () => {
      const apiKey = env.get('E2B_API_KEY')
      if (!apiKey) {
        const { Refusal } = await import('#app/shared/exceptions/refusal')
        throw new Refusal('spaces_unavailable', 'Terminal has no E2B: set E2B_API_KEY')
      }
      const apiUrl = env.get('E2B_API_URL')
      const sandboxUrl = env.get('E2B_SANDBOX_URL')
      return new E2bPlace({
        apiKey,
        ...(apiUrl && { apiUrl }),
        ...(sandboxUrl && { sandboxUrl }),
      })
    })
  }

  async ready() {
    if (this.#app.getEnvironment() !== 'web') return
    const logger = await this.#app.container.make('logger')
    if (!env.get('E2B_API_KEY')) {
      logger.warn('E2B_API_KEY is not set: no space can be made')
      return
    }
    if (!env.get('E2B_API_URL') || !env.get('E2B_SANDBOX_URL')) {
      logger.warn(
        'The spaces run on the public cloud of E2B: set both E2B_API_URL and E2B_SANDBOX_URL for your own',
      )
    }
    // Loaded late: the models need the database, which the commands may not have.
    const { recoverSpaces, watchSpaces } = await import('#app/spaces/services/watch-spaces')
    const place = await this.#app.container.make('spaces.place')
    const onError = (error: unknown) =>
      logger.error({ err: error }, 'The spaces could not be followed')
    this.#stop = watchSpaces(place, onError)
    recoverSpaces(place).catch(onError)
  }

  async shutdown() {
    this.#stop?.()
  }
}
