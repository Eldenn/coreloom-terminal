// Between a page and a terminal. Bytes go through as they are, in binary frames; everything else is
// JSON, in text frames.
import { setTimeout as sleep } from 'node:timers/promises'
import { type Attachment, type Size, UnknownSpace, type Watcher } from '@coreloom-terminal/spaces'
import vine from '@vinejs/vine'
import type { WebSocket } from 'ws'

const MAX_SIDE = 1_000
/** Past that, the page does not follow. Its terminal draws the whole screen again when it is back. */
const MAX_WAITING = 8 * 1024 ** 2

const sizeInput = vine.create({
  columns: vine.number({ strict: true }).withoutDecimals().range([1, MAX_SIDE]),
  rows: vine.number({ strict: true }).withoutDecimals().range([1, MAX_SIDE]),
})

/** Why a page must no longer see the terminal. */
export type Stop = 'signed_out' | 'stopped'

/**
 * What the page is told. `closed`: what ran there ended. `stopped`: the space no longer runs, or the
 * terminal was removed. `failed`: E2B does not answer. Nothing follows these three, nor `signed_out`.
 */
export type Status = 'connected' | 'reconnecting' | 'closed' | 'failed' | Stop

type End = Exclude<Status, 'connected' | 'reconnecting'> | 'left' | 'slow'

type Source = {
  attach(watcher: Watcher): Promise<Attachment>
  /** Asked before each connection, then from time to time. */
  check(): Promise<Stop | null>
  onError(error: unknown): void
}

type Times = { retries: number; wait: number; checkEvery: number; sizeWithin: number }
const TIMES: Times = { retries: 5, wait: 1_000, checkEvery: 60_000, sizeWithin: 5_000 }

/**
 * Shows a terminal in a page, until one of them leaves. The connection to the space may drop, as it
 * does when E2B starts the space over: the page stays, and gets the screen back.
 */
export async function showTerminal(
  socket: WebSocket,
  { attach, check, onError }: Source,
  times: Partial<Times> = {},
): Promise<void> {
  const { retries, wait, checkEvery, sizeWithin } = { ...TIMES, ...times }
  let size: Size = { columns: 80, rows: 24 }
  let attachment: Attachment | undefined
  const sized = Promise.withResolvers<void>()
  const stop = Promise.withResolvers<End>()
  const tell = (status: Status) => {
    if (socket.readyState === socket.OPEN) socket.send(JSON.stringify({ status }))
  }

  socket.on('message', async (data, isBinary) => {
    if (!Buffer.isBuffer(data)) return
    if (isBinary) return attachment?.write(data)
    const asked = await readSize(data.toString())
    if (!asked) return
    size = asked
    sized.resolve()
    // The connection may be dropping: the next one takes the new size.
    attachment?.resize(size).catch(() => {})
  })
  socket.once('close', () => stop.resolve('left'))
  const checking = setInterval(() => {
    check().then((reason) => reason && stop.resolve(reason), onError)
  }, checkEvery)

  /** One connection to the space. */
  async function connect(): Promise<End | 'lost'> {
    const ended = Promise.withResolvers<'closed' | 'lost'>()
    const shownAt = size
    attachment = await attach({
      ...shownAt,
      onData: (data) => {
        if (socket.readyState !== socket.OPEN) return
        if (socket.bufferedAmount > MAX_WAITING) stop.resolve('slow')
        else socket.send(data)
      },
      onEnd: (reason) => {
        attachment = undefined
        ended.resolve(reason)
      },
    })
    if (size !== shownAt) attachment.resize(size).catch(() => {})
    tell('connected')
    return Promise.race([ended.promise, stop.promise])
  }

  async function follow(): Promise<End> {
    // At the size of the page from the start, or the screen would jump.
    await Promise.race([sized.promise, stop.promise, sleep(sizeWithin)])
    for (let failures = 0; ; ) {
      try {
        const reason = await check()
        if (reason) return reason
        const end = await connect()
        if (end !== 'lost') return end
        failures = 0
      } catch (error) {
        if (error instanceof UnknownSpace) return 'stopped'
        failures += 1
        if (failures > retries) {
          onError(error)
          return 'failed'
        }
      }
      tell('reconnecting')
      const end = await Promise.race([stop.promise, sleep(wait)])
      if (end) return end
    }
  }

  const end = await follow()
  clearInterval(checking)
  // It would take long to say anything to a page that does not follow.
  if (end === 'slow') socket.terminate()
  else if (end !== 'left') {
    tell(end)
    socket.close()
  }
  // Only the screen of this page. The connection may be gone already.
  await attachment?.detach().catch(() => {})
}

/** The size of the page. Anything else it says is `undefined`. */
async function readSize(text: string): Promise<Size | undefined> {
  try {
    const [, size] = await sizeInput.tryValidate(JSON.parse(text))
    return size ?? undefined
  } catch {
    return undefined
  }
}
