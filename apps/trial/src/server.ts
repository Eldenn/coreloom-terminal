// The trial of the terminal, for one person on their own machine: it has no accounts, so it only
// answers to pages it served itself.
import { readFile } from 'node:fs/promises'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import path from 'node:path'
import { type Place, UnknownSpace } from '@coreloom-terminal/spaces'
import { WebSocketServer } from 'ws'
import { bridge } from './bridge.ts'

type Spaces = Pick<Place, 'list' | 'create' | 'attach' | 'wake' | 'pause' | 'remove'>

const PAGES = path.join(import.meta.dirname, '../dist')
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
}
const HEADERS = {
  // xterm writes its styles in the page as it goes.
  'content-security-policy':
    "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
}
const SPACE = /^\/api\/spaces\/([a-z0-9-]{1,64})(\/pause|\/terminal)?$/i

/**
 * A page of another site can send requests here, and even open a terminal: the browser says where it
 * comes from. The `host` stops a site that gives its own name to this machine.
 */
export function isAllowed({ headers, method }: IncomingMessage, needsOrigin = false): boolean {
  const { host = '', origin } = headers
  if (!/^(localhost|127\.0\.0\.1):\d+$/.test(host)) return false
  if (origin !== undefined) return origin === `http://${host}`
  return !needsOrigin && (method === 'GET' || method === 'HEAD')
}

function answer(response: ServerResponse, status: number, body?: unknown): void {
  response.writeHead(status, { ...HEADERS, 'content-type': 'application/json' })
  response.end(body === undefined ? undefined : JSON.stringify(body))
}

async function readName(request: IncomingMessage): Promise<string | undefined> {
  let text = ''
  for await (const chunk of request.setEncoding('utf8')) {
    text += chunk
    if (text.length > 1_000) return undefined
  }
  try {
    const { name } = JSON.parse(text)
    const trimmed = typeof name === 'string' ? name.trim() : ''
    return trimmed.length > 0 && trimmed.length <= 60 ? trimmed : undefined
  } catch {
    return undefined
  }
}

async function servePage(address: string, response: ServerResponse): Promise<void> {
  const file = path.join(PAGES, path.normalize(address === '/' ? '/index.html' : address))
  const type = TYPES[path.extname(file)]
  const content =
    file.startsWith(PAGES + path.sep) && type ? await readFile(file).catch(() => null) : null
  if (content === null) return answer(response, 404, { message: 'Not found' })
  response.writeHead(200, { ...HEADERS, 'content-type': type }).end(content)
}

async function handle(place: Spaces, request: IncomingMessage, response: ServerResponse) {
  if (!isAllowed(request)) return answer(response, 403, { message: 'Only from this page' })
  const { pathname } = new URL(request.url ?? '/', 'http://localhost')
  const operation = `${request.method} ${pathname}`
  if (operation === 'GET /api/spaces') return answer(response, 200, await place.list())
  if (operation === 'POST /api/spaces') {
    const name = await readName(request)
    if (!name) return answer(response, 422, { message: 'A name, of 60 characters at most' })
    return answer(response, 201, await place.create(name))
  }
  const [, id, action] = SPACE.exec(pathname) ?? []
  if (id && request.method === 'POST' && action === '/pause') await place.pause(id)
  else if (id && request.method === 'DELETE' && !action) await place.remove(id)
  else if (request.method === 'GET') return servePage(pathname, response)
  else return answer(response, 404, { message: 'Not found' })
  answer(response, 204)
}

export function createTrial(place: Spaces): Server {
  const server = createServer((request, response) => {
    handle(place, request, response).catch((error: unknown) => {
      if (error instanceof UnknownSpace) return answer(response, 404, { message: 'Not found' })
      console.error(error)
      answer(response, 502, { message: 'E2B did not answer as expected' })
    })
  })
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 1024 ** 2 })
  server.on('upgrade', (request, socket, head) => {
    const [, id, action] = SPACE.exec(request.url ?? '') ?? []
    if (!isAllowed(request, true) || !id || action !== '/terminal') return socket.destroy()
    sockets.handleUpgrade(request, socket, head, (opened) => {
      opened.on('error', () => opened.terminate())
      const awake: Pick<Place, 'attach'> = {
        async attach(...asked) {
          await place.wake(id)
          return place.attach(...asked)
        },
      }
      bridge(awake, id, opened).catch((error: unknown) => {
        console.error(error)
        opened.terminate()
      })
    })
  })
  return server
}
