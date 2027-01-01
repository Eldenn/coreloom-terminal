import { type IncomingMessage, ServerResponse } from 'node:http'
import { Socket } from 'node:net'
import type { Duplex } from 'node:stream'
import { setTimeout as sleep } from 'node:timers/promises'
import type { Logger } from '@adonisjs/core/logger'
import type { HttpServerService } from '@adonisjs/core/types'
import { type WebSocket, WebSocketServer } from 'ws'

const MAX_MESSAGE = 1024 ** 2
/** A page whose network is gone says nothing. */
const PING_EVERY = 30_000
const CLOSE_WITHIN = 2_000
/** Terminal stops: the page can come back. */
const GOING_AWAY = 1001

type Use = (socket: WebSocket) => Promise<void>

/**
 * AdonisJS does not know about WebSockets. Here, one starts as any other request: it goes through the
 * middleware to its route, which either refuses it or accepts it.
 */
export class WebSockets {
  readonly #server = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE })
  /** The requests that ask for a WebSocket, and what to do with it once a route accepted. */
  readonly #asked = new WeakMap<IncomingMessage, { use?: Use }>()
  readonly #silent = new WeakSet<WebSocket>()
  readonly #uses = new Set<Promise<void>>()
  readonly #logger: Logger
  #isClosing = false

  constructor(logger: Logger) {
    this.#logger = logger
  }

  get size(): number {
    return this.#server.clients.size
  }

  /** For a route. False when the request does not ask for a WebSocket. */
  accept(request: IncomingMessage, use: Use): boolean {
    const asked = this.#asked.get(request)
    if (asked) asked.use = use
    return asked !== undefined
  }

  listen(server: HttpServerService): void {
    server
      .getNodeServer()
      ?.on('upgrade', (request: IncomingMessage, socket: Duplex, head: Buffer) => {
        this.#upgrade(server, request, socket, head).catch((error: unknown) => {
          this.#logger.error({ err: error }, 'A WebSocket could not be opened')
          socket.destroy()
        })
      })
    setInterval(() => this.#ping(), PING_EVERY).unref()
  }

  /** The HTTP server only stops once they are closed. */
  async close(): Promise<void> {
    this.#isClosing = true
    for (const socket of this.#server.clients) socket.close(GOING_AWAY)
    await Promise.race([Promise.all(this.#uses), sleep(CLOSE_WITHIN, undefined, { ref: false })])
    for (const socket of this.#server.clients) socket.terminate()
  }

  async #upgrade(
    server: HttpServerService,
    request: IncomingMessage,
    socket: Duplex,
    head: Buffer,
  ): Promise<void> {
    // The browser may leave before the answer.
    const leave = () => {
      socket.destroy()
    }
    socket.on('error', leave)
    const asked: { use?: Use } = {}
    if (request.headers.upgrade?.toLowerCase() === 'websocket') this.#asked.set(request, asked)
    // Without a socket, it keeps the answer: it is only sent when it is a refusal.
    const response = new ServerResponse(request)
    response.shouldKeepAlive = false
    await server.handle(request, response)
    const { use } = asked
    if (this.#isClosing || !(socket instanceof Socket)) return leave()
    if (!use) {
      response.once('finish', () => socket.end())
      response.assignSocket(socket)
      return
    }
    socket.off('error', leave)
    this.#server.handleUpgrade(request, socket, head, (opened) => this.#start(opened, use))
  }

  #start(socket: WebSocket, use: Use): void {
    socket.on('error', () => socket.terminate())
    socket.on('pong', () => this.#silent.delete(socket))
    const used = use(socket)
      .catch((error: unknown) => {
        this.#logger.error({ err: error }, 'A WebSocket stopped')
        socket.terminate()
      })
      .finally(() => this.#uses.delete(used))
    this.#uses.add(used)
  }

  #ping(): void {
    for (const socket of this.#server.clients) {
      if (this.#silent.has(socket)) socket.terminate()
      else {
        this.#silent.add(socket)
        socket.ping()
      }
    }
  }
}
