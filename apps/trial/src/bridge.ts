// Between the browser and the terminal of a space. Bytes go through as they are, in binary frames;
// everything else is JSON, in text frames.
import type { Attachment, Place, Size } from '@coreloom-terminal/spaces'

const LARGEST = 1_000
const AGENT = { name: 'agent', program: 'claude' }

/** What the browser says: only the size of its screen. Anything else is `undefined`. */
export function readSize(text: string): Size | undefined {
  try {
    const { columns, rows } = JSON.parse(text)
    const isValid = [columns, rows].every(
      (value) => Number.isInteger(value) && value > 0 && value <= LARGEST,
    )
    return isValid ? { columns, rows } : undefined
  } catch {
    return undefined
  }
}

/** What is used of a WebSocket of `ws`. */
export type Browser = {
  readonly OPEN: number
  readonly readyState: number
  on(event: 'message', listener: (data: Buffer, isBinary: boolean) => void): unknown
  once(event: 'close', listener: () => void): unknown
  send(data: string | Uint8Array): void
  close(): void
}

export type Status = 'connected' | 'reconnecting' | 'closed' | 'failed'

/**
 * Shows the terminal of a space in a browser. The connection to the space may drop, as it does when
 * E2B starts the space over: the browser stays, and gets the screen back.
 */
export async function bridge(
  place: Pick<Place, 'attach'>,
  id: string,
  socket: Browser,
  { retries = 5, wait = 1_000 }: { retries?: number; wait?: number } = {},
): Promise<void> {
  let size: Size = { columns: 80, rows: 24 }
  let attachment: Attachment | undefined
  const isOpen = () => socket.readyState === socket.OPEN
  const tell = (status: Status) => {
    if (isOpen()) socket.send(JSON.stringify({ status }))
  }

  socket.on('message', (data: Buffer, isBinary) => {
    if (isBinary) return attachment?.write(data)
    const asked = readSize(data.toString())
    if (!asked) return
    size = asked
    // The connection may be dropping: the next one takes the new size.
    attachment?.resize(size).catch(() => {})
  })
  const gone = new Promise<'left'>((resolve) => socket.once('close', () => resolve('left')))

  for (let attempt = 0; isOpen(); attempt += 1) {
    try {
      const ended = Promise.withResolvers<'closed' | 'lost'>()
      attachment = await place.attach(id, AGENT, {
        ...size,
        onData: (data) => {
          if (isOpen()) socket.send(data)
        },
        onEnd: ended.resolve,
      })
      attempt = 0
      tell('connected')
      const reason = await Promise.race([ended.promise, gone])
      if (reason === 'left') return await attachment.detach().catch(() => {})
      attachment = undefined
      if (reason === 'closed') {
        tell('closed')
        return socket.close()
      }
    } catch (error) {
      if (attempt >= retries) {
        console.error(error)
        tell('failed')
        return socket.close()
      }
    }
    tell('reconnecting')
    await new Promise((resolve) => setTimeout(resolve, wait))
  }
}
