import { request } from 'node:http'
import type { Space } from '@coreloom-terminal/spaces'
import { UnknownSpace } from '@coreloom-terminal/spaces'
import { afterAll, beforeAll, expect, test, vi } from 'vitest'
import { WebSocket } from 'ws'
import { createTrial } from '../src/server.ts'

const place = {
  list: vi.fn(async (): Promise<Space[]> => []),
  create: vi.fn(
    async (name: string): Promise<Space> => ({
      id: 'one',
      name,
      state: 'running',
      createdAt: new Date(),
    }),
  ),
  attach: vi.fn(async () => {
    throw new Error('not in this test')
  }),
  wake: vi.fn(async (): Promise<void> => {}),
  pause: vi.fn(async (): Promise<void> => {}),
  remove: vi.fn(async (id: string): Promise<void> => {
    throw new UnknownSpace(id)
  }),
}
const server = createTrial(place)
let port: number
beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (address === null || typeof address === 'string') throw new Error('it does not listen')
  port = address.port
})
afterAll(() => void server.close())

/** `fetch` does not let one choose the host. */
function call(method: string, path: string, headers: Record<string, string> = {}, body = '') {
  return new Promise<{ status: number | undefined; text: string }>((resolve, reject) => {
    const sent = request({ port, host: '127.0.0.1', method, path, headers }, (response) => {
      let text = ''
      response.setEncoding('utf8').on('data', (part) => {
        text += part
      })
      response.on('end', () => resolve({ status: response.statusCode, text }))
    })
    sent.on('error', reject).end(body)
  })
}
const here = () => ({ origin: `http://localhost:${port}`, host: `localhost:${port}` })

test('answers its own page', async () => {
  expect((await call('GET', '/api/spaces', { host: `localhost:${port}` })).status).toBe(200)
  const made = await call('POST', '/api/spaces', here(), '{"name":" Crew "}')
  expect(made.status).toBe(201)
  expect(place.create).toHaveBeenCalledWith('Crew')
  expect((await call('POST', '/api/spaces/one/pause', here())).status).toBe(204)
  expect((await call('DELETE', '/api/spaces/other', here())).status).toBe(404)
  expect((await call('POST', '/api/spaces', here(), '{"name":""}')).status).toBe(422)
})

test('refuses the page of another site, and a name given to this machine', async () => {
  place.create.mockClear()
  const evil = { host: `localhost:${port}`, origin: 'https://evil.example' }
  expect((await call('POST', '/api/spaces', evil, '{"name":"x"}')).status).toBe(403)
  expect((await call('GET', '/api/spaces', evil)).status).toBe(403)
  const rebound = { host: `evil.example:${port}`, origin: `http://evil.example:${port}` }
  expect((await call('GET', '/api/spaces', rebound)).status).toBe(403)
  // A change always comes with an origin.
  expect((await call('DELETE', '/api/spaces/one', { host: here().host })).status).toBe(403)
  expect(place.create).not.toHaveBeenCalled()
})

test('opens no terminal for another site', async () => {
  for (const origin of ['https://evil.example', undefined]) {
    const socket = new WebSocket(`ws://localhost:${port}/api/spaces/one/terminal`, {
      ...(origin ? { origin } : {}),
    })
    await new Promise<void>((resolve, reject) => {
      socket.on('error', () => resolve())
      socket.on('open', () => reject(new Error('it opened')))
    })
  }
  expect(place.attach).not.toHaveBeenCalled()
})

test('serves nothing outside of its pages', async () => {
  for (const path of ['/../package.json', '/..%2fpackage.json', '/%2e%2e/package.json']) {
    const { status, text } = await call('GET', path, { host: here().host })
    expect(status).toBe(404)
    expect(text).not.toContain('coreloom-terminal/trial')
  }
})
