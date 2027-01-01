import type { Page, Route } from '@playwright/test'
import type { Space } from '../src/lib/api'

const LIMIT = 3
const STOPPED: Space['state'][] = ['paused', 'failed', 'lost']

/**
 * Stands in for the spaces of the API, which need E2B: its own tests cover the real ones. Nothing
 * moves by itself here: each test says when a space changes.
 */
export class FakeSpaces {
  spaces: Space[] = []
  /** What the next question other than a reading is refused with. */
  refusal: { status: number; code: string; details?: unknown } | null = null
  readonly asked: string[] = []
  #held: Promise<void> | null = null

  async on(page: Page): Promise<this> {
    await page.route(/\/api\/spaces(\/|\?|$)/, (route) => this.#answer(route))
    return this
  }

  add(space: Partial<Space>): Space {
    const id = this.spaces.length + 1
    const added: Space = {
      id,
      name: `Space ${id}`,
      branch: `terminal/space-${id}`,
      state: 'running',
      step: null,
      failure: null,
      createdAt: '2026-01-02T03:04:05.000+00:00',
      repositories: [],
      ...space,
    }
    this.spaces = [added, ...this.spaces]
    return added
  }

  change(id: number, change: Partial<Space>): void {
    this.spaces = this.spaces.map((space) => (space.id === id ? { ...space, ...change } : space))
  }

  /** Keeps the next question other than a reading without an answer, until this is called. */
  hold(): () => void {
    let release = () => {}
    this.#held = new Promise((resolve) => {
      release = resolve
    })
    return release
  }

  async #answer(route: Route): Promise<void> {
    const request = route.request()
    const { pathname, search } = new URL(request.url())
    const [, , , id, action] = pathname.split('/')
    if (request.method() === 'GET') {
      const taken = this.spaces.filter(({ state }) => !STOPPED.includes(state)).length
      return route.fulfill({ json: { spaces: this.spaces, room: { taken, limit: LIMIT } } })
    }
    this.asked.push(`${request.method()} ${pathname}${search}`)
    const held = this.#held
    this.#held = null
    await held
    if (this.refusal) {
      const { status, ...error } = this.refusal
      this.refusal = null
      return route.fulfill({ status, json: { message: 'Refused', ...error } })
    }
    if (request.method() === 'DELETE') {
      this.spaces = this.spaces.filter((space) => space.id !== Number(id))
      return route.fulfill({ status: 204 })
    }
    if (action) this.change(Number(id), { state: action === 'pause' ? 'pausing' : 'resuming' })
    else this.add({ name: request.postDataJSON().name, state: 'creating', step: 'image' })
    const space = action ? this.spaces.find((one) => one.id === Number(id)) : this.spaces[0]
    return route.fulfill({ status: 202, json: { space } })
  }
}
