// Runs after `spaces.spec.ts`, which starts without the stand-in for E2B that is bound here.
import { once } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'
import app from '@adonisjs/core/services/app'
import server from '@adonisjs/core/services/server'
import testUtils from '@adonisjs/core/services/test_utils'
import { UnknownSpace } from '@coreloom-terminal/spaces'
import { test } from '@japa/runner'
import { WebSocket, WebSocketServer } from 'ws'
import { WebSockets } from '#app/shared/http/web-sockets'
import Session from '#app/spaces/models/session'
import Space from '#app/spaces/models/space'
import { type Stop, showTerminal } from '#app/spaces/services/show-terminal'
import env from '#start/env'
import { Browser } from '#tests/browser'
import { logto } from '#tests/logto'
import { FakePlace, type FakeScreen } from '#tests/place-stand-in'

const HOME = env.get('APP_URL')
let place: FakePlace
let pages: Page[]

async function signedIn(name = 'ada'): Promise<Browser> {
  logto.person = { sub: name, name, email: `${name}@coreloom.test`, email_verified: true }
  const browser = new Browser()
  await browser.signIn()
  return browser
}

async function until<Found>(find: () => Found | Promise<Found>, what: string) {
  for (let left = 300; left > 0; left -= 1) {
    const found = await find()
    if (found) return found
    await sleep(10)
  }
  throw new Error(`${what} never came`)
}

/** A space that runs, made as people make it. Returns its address. */
async function create(browser: Browser): Promise<{ id: number; path: string }> {
  await browser.call('POST', '/api/spaces', { name: 'Crew', repositoryIds: [] })
  const { id } = await until(
    () => Space.query().where('state', 'running').orderBy('id', 'desc').first(),
    'the space',
  )
  return { id, path: `/api/spaces/${id}` }
}

async function agentOf(spaceId: number): Promise<number> {
  return (await Session.findByOrFail({ spaceId, tool: 'claude_code' })).id
}

/** What a page does with a terminal. */
class Page {
  readonly socket: WebSocket
  readonly statuses: string[] = []
  shown = ''

  constructor(browser: Browser, path: string, origin: string | undefined = HOME) {
    this.socket = new WebSocket(new URL(path, HOME.replace(/^http/, 'ws')), {
      headers: { cookie: browser.cookie },
      ...(origin !== undefined && { origin }),
    })
    this.socket.on('message', (data, isBinary) => {
      if (isBinary) this.shown += data.toString()
      else this.statuses.push(JSON.parse(data.toString()).status)
    })
    this.socket.on('error', () => {})
    pages.push(this)
  }

  /** Opens the terminal at this size. */
  async start(columns = 100, rows = 30): Promise<FakeScreen> {
    const before = place.screens.length
    await until(() => this.socket.readyState === WebSocket.OPEN, 'the WebSocket')
    this.resize(columns, rows)
    await this.sees('connected')
    const screen = place.screens[before]
    if (!screen) throw new Error('no terminal was opened')
    return screen
  }

  resize(columns: number, rows: number): void {
    this.socket.send(JSON.stringify({ columns, rows }))
  }

  sees(status: string) {
    return until(() => this.statuses.at(-1) === status, `"${status}"`)
  }
}

/** What answers instead of a WebSocket. */
async function refusal(browser: Browser, path: string, origin?: string | null) {
  const socket = new WebSocket(new URL(path, HOME.replace(/^http/, 'ws')), {
    headers: { cookie: browser.cookie },
    ...(origin !== null && { origin: origin ?? HOME }),
  })
  socket.on('error', () => {})
  const [, response] = await once(socket, 'unexpected-response')
  let text = ''
  for await (const part of response) text += part
  return { status: response.statusCode, body: JSON.parse(text) }
}

const useSpaces = async () => {
  place = await FakePlace.start()
  pages = []
  app.container.bindValue('spaces.place', place)
  const truncate = await testUtils.db().truncate()
  return async () => {
    for (const { socket } of pages) socket.terminate()
    const webSockets = await app.container.make(WebSockets)
    await until(() => webSockets.size === 0, 'the end of the WebSockets')
    await truncate()
    await place.close()
  }
}

test.group('The sessions of a space', (group) => {
  group.each.setup(useSpaces)

  test('start with the agent, then shells open and close', async ({ assert }) => {
    const ada = await signedIn()
    const { id, path } = await create(ada)
    const agent = await agentOf(id)
    const opened = await ada.call('POST', `${path}/sessions`, { tool: 'shell' })
    assert.equal(opened.status, 201)
    const shell = await Session.findByOrFail({ spaceId: id, tool: 'shell' })
    const { status, body } = await ada.call('GET', `${path}/sessions`)
    assert.equal(status, 200)
    assert.containSubset(body, {
      sessions: [
        { id: agent, tool: 'claude_code' },
        { id: shell.id, tool: 'shell' },
      ],
    })

    assert.equal((await ada.call('DELETE', `${path}/sessions/${shell.id}`)).status, 204)
    assert.include(place.commands.at(-1), `kill-session -t '=shell-${shell.id}'`)
    assert.isNull(await Session.find(shell.id))
    assert.equal((await ada.call('DELETE', `${path}/sessions/${shell.id}`)).status, 404)

    const kept = await ada.call('DELETE', `${path}/sessions/${agent}`)
    assert.equal(kept.status, 409)
    assert.containSubset(kept.body, { code: 'session_kept' })
  })

  test('are eight shells at most, even asked at once', async ({ assert }) => {
    const ada = await signedIn()
    const { path } = await create(ada)
    const answers = await Promise.all(
      Array.from({ length: 10 }, () => ada.call('POST', `${path}/sessions`, { tool: 'shell' })),
    )
    assert.lengthOf(
      answers.filter(({ status }) => status === 201),
      8,
    )
    const refused = answers.find(({ status }) => status === 409)
    assert.containSubset(refused?.body, { code: 'shells_limit', details: { limit: 8 } })
  })

  test('are one agent per space, and go with it', async ({ assert }) => {
    const ada = await signedIn()
    const { id, path } = await create(ada)
    await assert.rejects(() => Session.create({ spaceId: id, tool: 'claude_code' }))
    assert.equal((await ada.call('DELETE', `${path}?discard=true`)).status, 204)
    assert.isEmpty(await Session.all())
  })

  test('refuse another tool, and a space that is paused', async ({ assert }) => {
    const ada = await signedIn()
    const { id, path } = await create(ada)
    for (const body of [{}, { tool: 'claude_code' }, { tool: 'vim' }]) {
      assert.equal((await ada.call('POST', `${path}/sessions`, body)).status, 422)
    }
    await ada.call('POST', `${path}/sessions`, { tool: 'shell' })
    const shell = await Session.findByOrFail({ spaceId: id, tool: 'shell' })
    await Space.query().where('id', id).update({ state: 'paused' })
    const commands = place.commands.length
    for (const [method, address] of [
      ['POST', `${path}/sessions`],
      ['DELETE', `${path}/sessions/${shell.id}`],
    ] as const) {
      const { status, body } = await ada.call(method, address, { tool: 'shell' })
      assert.equal(status, 409)
      assert.containSubset(body, { code: 'space_busy' })
    }
    // A command would have woken it up.
    assert.lengthOf(place.commands, commands)
    assert.equal((await ada.call('GET', `${path}/sessions`)).status, 200)
  })

  test('belong to one person, who is signed in', async ({ assert }) => {
    const ada = await signedIn()
    const { id, path } = await create(ada)
    const agent = await agentOf(id)
    const bob = await signedIn('bob')
    for (const [browser, status] of [
      [bob, 404],
      [new Browser(), 401],
    ] as const) {
      for (const [method, address] of [
        ['GET', `${path}/sessions`],
        ['POST', `${path}/sessions`],
        ['DELETE', `${path}/sessions/${agent}`],
      ] as const) {
        const answer = await browser.call(
          method,
          address,
          method === 'POST' ? { tool: 'shell' } : undefined,
        )
        assert.equal(answer.status, status, `${method} ${address}`)
      }
      const answer = await refusal(browser, `${path}/sessions/${agent}/terminal`)
      assert.equal(answer.status, status)
    }
    // Through a space of their own, either.
    const own = await create(bob)
    const answer = await refusal(bob, `${own.path}/sessions/${agent}/terminal`)
    assert.equal(answer.status, 404)
    assert.isEmpty(place.screens)
  })
})

test.group('A terminal in a page', (group) => {
  group.each.setup(useSpaces)

  test('passes bytes both ways, at the size of the page', async ({ assert }) => {
    const ada = await signedIn()
    const { id, path } = await create(ada)
    const page = new Page(ada, `${path}/sessions/${await agentOf(id)}/terminal`)
    const screen = await page.start(120, 40)
    assert.deepEqual(screen.terminal, { name: 'agent', program: 'claude' })
    assert.containSubset(screen.watcher, { columns: 120, rows: 40 })
    screen.watcher.onData(Buffer.from('héllo'))
    await until(() => page.shown === 'héllo', 'what is shown')
    page.socket.send(Buffer.from('ls\r'))
    await until(() => screen.typed === 'ls\r', 'what is typed')
    for (const wrong of ['', '{}', 'null', '{"columns":0,"rows":9}', '{"columns":9.5,"rows":9}']) {
      page.socket.send(wrong)
    }
    page.resize(50, 20)
    await until(() => screen.size.columns === 50, 'the new size')
    assert.deepEqual(screen.size, { columns: 50, rows: 20 })
  })

  test('goes on without its page, and shows in two at once', async ({ assert }) => {
    const ada = await signedIn()
    const { path } = await create(ada)
    await ada.call('POST', `${path}/sessions`, { tool: 'shell' })
    const { id } = await Session.findByOrFail('tool', 'shell')
    const address = `${path}/sessions/${id}/terminal`
    const [one, other] = [new Page(ada, address), new Page(ada, address)]
    const first = await one.start()
    const second = await other.start()
    assert.deepEqual(first.terminal, { name: `shell-${id}` })
    assert.deepEqual(second.terminal, first.terminal)
    one.socket.close()
    await until(() => first.isLeft, 'the end of the first screen')
    assert.isFalse(second.isLeft)
    assert.notInclude(place.commands.join(), 'kill-session')
  })

  test('comes back after a lost connection, and says when it ended', async ({ assert }) => {
    const ada = await signedIn()
    const { id, path } = await create(ada)
    const page = new Page(ada, `${path}/sessions/${await agentOf(id)}/terminal`)
    const screen = await page.start()
    page.resize(90, 25)
    await until(() => screen.size.columns === 90, 'the new size')
    screen.watcher.onEnd('lost')
    await until(() => place.screens.length === 2, 'the second connection')
    await page.sees('connected')
    assert.deepEqual(page.statuses, ['connected', 'reconnecting', 'connected'])
    assert.containSubset(place.screens[1]?.watcher, { columns: 90, rows: 25 })
    place.screens[1]?.watcher.onEnd('closed')
    await once(page.socket, 'close')
    assert.equal(page.statuses.at(-1), 'closed')
  })

  test('never wakes up a space that someone pauses', async ({ assert }) => {
    const ada = await signedIn()
    const { id, path } = await create(ada)
    const address = `${path}/sessions/${await agentOf(id)}/terminal`
    const page = new Page(ada, address)
    await page.start()
    await ada.call('POST', `${path}/pause`)
    await once(page.socket, 'close')
    assert.equal(page.statuses.at(-1), 'stopped')
    assert.lengthOf(place.screens, 1)
    assert.equal([...place.spaces.values()][0]?.state, 'paused')
    assert.deepEqual((await refusal(ada, address)).status, 409)
  })

  test('opens for the pages of Terminal only', async ({ assert }) => {
    const ada = await signedIn()
    const { id, path } = await create(ada)
    const address = `${path}/sessions/${await agentOf(id)}/terminal`
    for (const origin of ['https://evil.example', 'http://notes.coreloom.localhost', null]) {
      assert.equal((await refusal(ada, address, origin)).status, 403)
    }
    assert.isEmpty(place.screens)
    assert.equal((await ada.call('GET', address)).status, 426)
    // No other address opens one.
    assert.equal((await refusal(ada, '/api/session')).status, 200)
    assert.equal((await refusal(ada, '/api/nothing')).status, 404)
  })

  test('is refused to someone who signed out since', async ({ assert }) => {
    const ada = await signedIn()
    const { id, path } = await create(ada)
    const page = new Page(ada, `${path}/sessions/${await agentOf(id)}/terminal`)
    const screen = await page.start()
    assert.equal((await ada.call('POST', '/auth/logout')).status, 200)
    // The next check says it, and a new connection is one.
    screen.watcher.onEnd('lost')
    await once(page.socket, 'close')
    assert.equal(page.statuses.at(-1), 'signed_out')
    assert.lengthOf(place.screens, 1)
  })

  test('is closed when Terminal stops, which does not wait for the page', async ({ assert }) => {
    const ada = await signedIn()
    const { id, path } = await create(ada)
    const own = new WebSockets(await app.container.make('logger'))
    const shared = await app.container.make(WebSockets)
    const nodeServer = server.getNodeServer()
    const listeners = nodeServer?.listeners('upgrade') ?? []
    nodeServer?.removeAllListeners('upgrade')
    app.container.bindValue(WebSockets, own)
    try {
      own.listen(server)
      const page = new Page(ada, `${path}/sessions/${await agentOf(id)}/terminal`)
      const screen = await page.start()
      const closed = once(page.socket, 'close')
      await own.close()
      assert.equal((await closed)[0], 1001)
      assert.isTrue(screen.isLeft)
      assert.equal(own.size, 0)
    } finally {
      app.container.bindValue(WebSockets, shared)
      nodeServer?.removeAllListeners('upgrade')
      for (const listener of listeners) nodeServer?.on('upgrade', (...said) => listener(...said))
    }
  })
})

/** Both ends of a WebSocket, without Terminal between them. */
async function stillPage() {
  const sockets = new WebSocketServer({ port: 0, host: '127.0.0.1' })
  await once(sockets, 'listening')
  const address = sockets.address()
  if (address === null || typeof address === 'string') throw new Error('it does not listen')
  const page = new WebSocket(`ws://127.0.0.1:${address.port}`)
  const statuses: string[] = []
  page.on('message', (data, isBinary) => {
    if (!isBinary) statuses.push(JSON.parse(data.toString()).status)
  })
  const socket = await new Promise<WebSocket>((resolve) => sockets.once('connection', resolve))
  page.once('close', () => sockets.close())
  return { socket, page, statuses }
}

test.group('What a terminal does with a page', () => {
  test('gives up when E2B never answers', async ({ assert }) => {
    const { socket, statuses } = await stillPage()
    const errors: unknown[] = []
    let asked = 0
    await showTerminal(
      socket,
      {
        attach: async () => {
          asked += 1
          throw new Error('no answer')
        },
        check: async () => null,
        onError: (error) => errors.push(error),
      },
      { retries: 2, wait: 1, sizeWithin: 1 },
    )
    assert.equal(asked, 3)
    assert.lengthOf(errors, 1)
    await until(() => statuses.at(-1) === 'failed', 'the failure')
  })

  test('stops at once when the space is gone', async ({ assert }) => {
    const { socket, statuses } = await stillPage()
    await showTerminal(
      socket,
      {
        attach: async (): Promise<never> => {
          throw new UnknownSpace('one')
        },
        check: async () => null,
        onError: () => {},
      },
      { sizeWithin: 1 },
    )
    await until(() => statuses.length > 0, 'the end')
    assert.deepEqual(statuses, ['stopped'])
  })

  test('stops while it is shown, once the person may not see it', async ({ assert }) => {
    const { socket, statuses } = await stillPage()
    let reason: Stop | null = null
    let isLeft = false
    await showTerminal(
      socket,
      {
        attach: async () => {
          reason = 'signed_out'
          return {
            write: () => {},
            resize: async () => {},
            detach: async () => {
              isLeft = true
            },
          }
        },
        check: async () => reason,
        onError: () => {},
      },
      { checkEvery: 5, sizeWithin: 1 },
    )
    await until(() => statuses.at(-1) === 'signed_out', 'the end')
    assert.deepEqual(statuses, ['connected', 'signed_out'])
    assert.isTrue(isLeft)
  })

  test('lets go of a page that does not follow', async ({ assert }) => {
    const { socket, page } = await stillPage()
    // Nothing is read on the side of the page.
    page.pause()
    let isLeft = false
    const shown = showTerminal(
      socket,
      {
        attach: async ({ onData }) => {
          const part = Buffer.alloc(1024 ** 2)
          for (let sent = 0; sent < 40; sent += 1) onData(part)
          return {
            write: () => {},
            resize: async () => {},
            detach: async () => {
              isLeft = true
            },
          }
        },
        check: async () => null,
        onError: () => {},
      },
      { sizeWithin: 1 },
    )
    await shown
    await until(() => socket.readyState === WebSocket.CLOSED, 'the end')
    assert.isTrue(isLeft)
    page.terminate()
  })
})
