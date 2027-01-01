import { once } from 'node:events'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { createServer as createSecureServer } from 'node:https'

type FakeRepository = { branch: string | null; canPush: boolean }
export type Answer = (response: ServerResponse) => void

const COMMIT = 'f830b0c37fe75ac471227d0c3843469683f902e7'

export const packet = (text: string) => (text.length + 4).toString(16).padStart(4, '0') + text

/** What Git answers over HTTP to the two questions of Terminal, on a server of its own. */
export class FakeGit {
  url = ''
  token = 'glpat-ada'
  readonly repositories = new Map<string, FakeRepository>()
  /** The ones received, such as `git-upload-pack /team/app.git/info/refs`. */
  readonly requests: string[] = []
  /** Given instead of the answer to the requests that match. */
  failure: { matches: RegExp; answer: Answer } | undefined
  readonly #scheme: 'http' | 'https'
  readonly #server: Server

  /** With a certificate for `localhost`, it speaks HTTPS: an installed Terminal asks for it. */
  constructor(tls?: { key: string; cert: string }) {
    const answer = (request: IncomingMessage, response: ServerResponse) =>
      this.#answer(request, response)
    this.#scheme = tls ? 'https' : 'http'
    this.#server = tls ? createSecureServer(tls, answer) : createServer(answer)
  }

  async start(): Promise<this> {
    this.#server.listen(0, 'localhost')
    await once(this.#server, 'listening')
    const address = this.#server.address()
    if (address === null || typeof address === 'string') throw new Error('No port')
    this.url = `${this.#scheme}://localhost:${address.port}`
    return this
  }

  close(): void {
    this.#server.closeAllConnections()
    this.#server.close()
  }

  reset(): void {
    this.repositories.clear()
    this.requests.length = 0
    this.failure = undefined
    this.token = 'glpat-ada'
  }

  add(path: string, repository: Partial<FakeRepository> = {}): string {
    this.repositories.set(`/${path}.git`, { branch: 'main', canPush: true, ...repository })
    return `${this.url}/${path}`
  }

  #answer({ url = '', headers }: IncomingMessage, response: ServerResponse): void {
    const { pathname, searchParams } = new URL(url, this.url)
    const service = searchParams.get('service') ?? ''
    const request = `${service} ${pathname}`
    this.requests.push(request)
    if (this.failure?.matches.test(request)) {
      this.failure.answer(response)
      return
    }
    const credentials = headers.authorization?.split(' ')[1] ?? ''
    const [, password] = Buffer.from(credentials, 'base64').toString().split(':')
    const repository = this.repositories.get(pathname.replace(/\/info\/refs$/, ''))
    if (password !== this.token) {
      response.writeHead(401).end()
    } else if (!repository) {
      response.writeHead(404).end()
    } else if (service === 'git-receive-pack' && !repository.canPush) {
      response.writeHead(403).end()
    } else {
      response.writeHead(200, { 'content-type': `application/x-${service}-advertisement` })
      response.end(advertisement(service, repository.branch))
    }
  }
}

/** As Git 2.53 writes it. */
function advertisement(service: string, branch: string | null): string {
  const reference = branch === null ? `${'0'.repeat(40)} capabilities^{}` : `${COMMIT} HEAD`
  const symref = service === 'git-upload-pack' && branch ? ` symref=HEAD:refs/heads/${branch}` : ''
  const first = `${reference}\0side-band-64k ofs-delta${symref} agent=git/2.53.0\n`
  return `${packet(`# service=${service}\n`)}0000${packet(first)}0000`
}
