import { Refusal } from '#app/shared/exceptions/refusal'

/** https://git-scm.com/docs/protocol-common#_pkt_line_format */
const LENGTH_SIZE = 4
const MAX_PACKET = 65_520

export type GitService = 'git-upload-pack' | 'git-receive-pack'

/**
 * What a Git server can do, from the answer to `info/refs`:
 * https://git-scm.com/docs/http-protocol#_smart_clients. It is on the first reference, so the rest
 * is not read: a large repository has megabytes of them, and any site can be behind an address.
 */
export async function readCapabilities(response: Response, service: GitService): Promise<string[]> {
  const type = response.headers.get('content-type')
  if (type !== `application/x-${service}-advertisement` || response.body === null) throw notGit()

  const packets = readPackets(response.body)
  const next = async () => (await packets.next()).value
  try {
    if ((await next())?.trimEnd() !== `# service=${service}` || (await next()) !== null) {
      throw notGit()
    }
    const first = await next()
    // An empty repository, for an old server. A recent one gives a reference that does not exist.
    if (first === null) return []
    const capabilities = first && /^[\da-f]{40,64} [^\0]+\0(.*)\n?$/.exec(first)?.[1]
    if (!capabilities) throw notGit()
    return capabilities.trim().split(' ')
  } finally {
    // Also closes the connection.
    await packets.return(undefined)
  }
}

/** The packets of an answer, one by one. Null for the one that ends a section. */
async function* readPackets(
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<string | null, undefined, void> {
  let received = Buffer.alloc(0)
  let size: number | undefined
  for await (const chunk of body) {
    received = Buffer.concat([received, chunk])
    while (received.length >= (size ?? LENGTH_SIZE)) {
      if (size === undefined) {
        size = sizeOf(received)
        continue
      }
      yield size === 0 ? null : received.toString('utf8', LENGTH_SIZE, size)
      received = received.subarray(size || LENGTH_SIZE)
      size = undefined
    }
  }
}

function sizeOf(packet: Buffer): number {
  const digits = packet.toString('latin1', 0, LENGTH_SIZE)
  const size = /^[\da-f]{4}$/i.test(digits) ? Number.parseInt(digits, 16) : Number.NaN
  if (size === 0 || (size >= LENGTH_SIZE && size <= MAX_PACKET)) return size
  throw notGit()
}

export function notGit(): Refusal {
  return new Refusal('not_git', 'This address does not answer as a Git repository')
}
