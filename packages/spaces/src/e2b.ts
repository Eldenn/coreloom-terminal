// The spaces are the sandboxes of E2B, on this machine. No other file knows about E2B.
import { setTimeout as sleep } from 'node:timers/promises'
import {
  AuthenticationError,
  type BuildOptions,
  CommandExitError,
  type ConnectionOpts,
  NotFoundError,
  Sandbox,
  type SandboxConnectOpts,
  type SandboxInfo,
  type SandboxListOpts,
  type SandboxOpts,
  Template,
  type TemplateClass,
} from 'e2b'
import {
  type Attachment,
  CommandFailed,
  type Place,
  PlaceError,
  type Space,
  SpaceAsleep,
  type Terminal,
  UnknownSpace,
  type Watcher,
} from './place.ts'
import { attachCommand } from './session.ts'
import {
  BASE,
  HOME,
  RESOURCES,
  ROOT_COMMANDS,
  TEMPLATE_NAME,
  USER_COMMANDS,
  WORK_FOLDER,
} from './template.ts'
import { orderedWriter } from './writer.ts'

const MINUTE = 60_000
/** Without Terminal to put it off, a space pauses after this long. */
export const STAYS_FOR = 15 * MINUTE
/** The spaces of Terminal, among those of the other apps that use the same E2B. */
const OWNER = { app: 'coreloom-terminal' }

/** In characters. Far more than what Terminal asks for, and little enough to keep. */
const MAX_OUTPUT = 1_000_000

/** What a space must not reach: the network around this machine. */
export const PRIVATE_NETWORKS = [
  '10.0.0.0/8',
  '100.64.0.0/10',
  '169.254.0.0/16',
  '172.16.0.0/12',
  '192.168.0.0/16',
]

/** Other apps use the same E2B: it can be full before the limit of Terminal is reached. */
/** E2B says that a space is paused a few seconds before its memory is free again. */
const MEMORY_TRIES = 40
const MEMORY_WAIT = 500
const NO_MEMORY = /cannot allocate|failed to place sandbox/i

export type E2bSettings = { apiKey: string; apiUrl?: string; sandboxUrl?: string }

export function settingsFrom(environment: NodeJS.ProcessEnv): E2bSettings {
  const { E2B_API_KEY: apiKey, E2B_API_URL: apiUrl, E2B_SANDBOX_URL: sandboxUrl } = environment
  if (!apiKey) throw new Error('E2B_API_KEY is missing: copy .env.example to .env and fill it in')
  return { apiKey, ...(apiUrl ? { apiUrl } : {}), ...(sandboxUrl ? { sandboxUrl } : {}) }
}

type Pages<Item> = { readonly hasNext: boolean; nextItems(): Promise<Item[]> }
type SandboxState = Pick<SandboxInfo, 'sandboxId' | 'metadata' | 'state' | 'startedAt' | 'endAt'>
type TerminalOfE2b = { readonly pid: number; readonly exitCode?: number | undefined } & {
  wait(): Promise<unknown>
}
type Pty = {
  create(options: {
    cols: number
    rows: number
    onData: (data: Uint8Array) => void
    timeoutMs: number
    envs: Record<string, string>
  }): Promise<TerminalOfE2b>
  sendInput(pid: number, data: Uint8Array): Promise<void>
  resize(pid: number, size: { cols: number; rows: number }): Promise<void>
  kill(pid: number): Promise<boolean>
}

type Commands = {
  run(
    command: string,
    options: {
      background: true
      retainOutput: false
      cwd: string
      timeoutMs: number
      envs: Record<string, string>
      onStdout: (data: string) => void
      onStderr: (data: string) => void
    },
  ): Promise<{ wait(): Promise<unknown>; kill(): Promise<boolean> }>
}
type Files = { write(path: string, content: string): Promise<unknown> }

type Build = Omit<BuildOptions, 'alias'>

/** The parts of E2B in use, so that the tests can stand in for them. */
export type E2b = {
  create(template: string, options: SandboxOpts): Promise<{ sandboxId: string }>
  connect(
    id: string,
    options: SandboxConnectOpts,
  ): Promise<{ pty: Pty; commands: Commands; files: Files }>
  list(options: SandboxListOpts): Pages<SandboxState>
  getInfo(id: string, options: ConnectionOpts): Promise<SandboxState>
  setTimeout(id: string, timeoutMs: number, options: ConnectionOpts): Promise<void>
  pause(id: string, options: ConnectionOpts): Promise<unknown>
  kill(id: string, options: ConnectionOpts): Promise<unknown>
  templateExists(name: string, options: ConnectionOpts): Promise<boolean>
  listTemplates(options: ConnectionOpts): Pages<{ names: string[]; buildStatus: string }>
  buildTemplate(template: TemplateClass, name: string, options: Build): Promise<unknown>
}
const E2B: E2b = {
  create: (template, options) => Sandbox.create(template, options),
  connect: (id, options) => Sandbox.connect(id, options),
  list: (options) => Sandbox.list(options),
  getInfo: (id, options) => Sandbox.getInfo(id, options),
  setTimeout: (id, timeoutMs, options) => Sandbox.setTimeout(id, timeoutMs, options),
  pause: (id, options) => Sandbox.pause(id, options),
  kill: (id, options) => Sandbox.kill(id, options),
  templateExists: (name, options) => Template.exists(name, options),
  listTemplates: (options) => Template.list(options),
  buildTemplate: (template, name, options) => Template.build(template, name, options),
}

const spaceOf = ({ sandboxId, metadata, state, startedAt }: SandboxState): Space => ({
  id: sandboxId,
  name: metadata.name ?? sandboxId,
  state,
  createdAt: new Date(metadata.createdAt ?? startedAt),
  ...(metadata.tag !== undefined && { tag: metadata.tag }),
})

export class E2bPlace implements Place {
  readonly #connection: ConnectionOpts
  readonly #e2b: E2b
  readonly #now: () => number
  readonly #wait: (duration: number) => Promise<unknown>
  #preparing: Promise<void> | undefined

  constructor(
    settings: E2bSettings,
    {
      e2b = E2B,
      now = Date.now,
      wait = sleep,
    }: {
      e2b?: E2b
      now?: () => number
      wait?: (duration: number) => Promise<unknown>
    } = {},
  ) {
    this.#connection = settings
    this.#e2b = e2b
    this.#now = now
    this.#wait = wait
  }

  /** One build for everyone who waits for it. */
  prepare(onLog: (line: string) => void): Promise<void> {
    this.#preparing ??= this.#build(onLog).finally(() => {
      this.#preparing = undefined
    })
    return this.#preparing
  }

  async #build(onLog: (line: string) => void): Promise<void> {
    if (await this.#isBuilt()) return
    const template = Template()
      .fromImage(BASE)
      .runCmd(ROOT_COMMANDS, { user: 'root' })
      .runCmd(USER_COMMANDS, { user: 'user' })
    await this.#e2b.buildTemplate(template, TEMPLATE_NAME, {
      ...this.#connection,
      ...RESOURCES,
      onBuildLogs: ({ message }) => onLog(message),
    })
  }

  /** A name exists as soon as its build starts, even when that build failed. */
  async #isBuilt(): Promise<boolean> {
    const exists = this.#e2b.templateExists(TEMPLATE_NAME, this.#connection)
    if (!(await exists.catch(explain))) return false
    const pages = this.#e2b.listTemplates(this.#connection)
    while (pages.hasNext) {
      for (const { names, buildStatus } of await pages.nextItems()) {
        const isOurs = names.some(
          (name) => name === TEMPLATE_NAME || name.endsWith(`/${TEMPLATE_NAME}`),
        )
        if (isOurs) return buildStatus === 'ready'
      }
    }
    return false
  }

  async list(): Promise<Space[]> {
    const pages = this.#e2b.list({
      ...this.#connection,
      query: { metadata: OWNER, state: ['running', 'paused'] },
    })
    const spaces: Space[] = []
    while (pages.hasNext) {
      spaces.push(...(await pages.nextItems().catch(explain)).map(spaceOf))
    }
    return spaces.sort((one, other) => one.createdAt.getTime() - other.createdAt.getTime())
  }

  async create(name: string, { tag }: { tag?: string } = {}): Promise<Space> {
    const createdAt = new Date(this.#now())
    const tagged = tag !== undefined && { tag }
    const { sandboxId } = await this.#withMemory(() =>
      this.#e2b.create(TEMPLATE_NAME, {
        ...this.#connection,
        timeoutMs: STAYS_FOR,
        // Its age starts again each time it wakes up: ours does not.
        metadata: { ...OWNER, name, createdAt: createdAt.toISOString(), ...tagged },
        network: { denyOut: PRIVATE_NETWORKS },
        lifecycle: { onTimeout: 'pause', autoResume: false },
      }),
    )
    return { id: sandboxId, name, state: 'running', createdAt, ...tagged }
  }

  async attach(id: string, shown: Terminal, watcher: Watcher): Promise<Attachment> {
    // Connecting would wake it up, and take memory that nobody counted.
    if ((await this.#own(id)).state === 'paused') throw new SpaceAsleep(id)
    const { pty } = await this.#connect(id)
    const { columns: cols, rows, onData, onEnd } = watcher
    let detached = false
    const terminal = await pty.create({
      cols,
      rows,
      onData,
      // As long as someone looks.
      timeoutMs: 0,
      envs: { TERM: 'xterm-256color', COLORTERM: 'truecolor', LANG: 'C.UTF-8' },
    })
    const end = (reason: 'closed' | 'lost') => {
      if (!detached) onEnd(reason)
      detached = true
    }
    terminal.wait().then(
      () => end('closed'),
      // An exit code other than 0 is an answer: the terminal did end.
      () => end(hasExited(terminal) ? 'closed' : 'lost'),
    )
    const write = orderedWriter((data) => pty.sendInput(terminal.pid, data))
    const type = (data: Uint8Array) => {
      // The connection is gone: `wait` says so to whoever looks.
      write(data).catch(() => {})
    }
    type(Buffer.from(`${attachCommand(shown, WORK_FOLDER)}\n`))
    return {
      write: type,
      resize: (size) => pty.resize(terminal.pid, { cols: size.columns, rows: size.rows }),
      detach: async () => {
        detached = true
        // Only this screen: tmux keeps the terminal.
        await pty.kill(terminal.pid)
      },
    }
  }

  async wake(id: string): Promise<void> {
    await this.#own(id)
    await this.#connect(id)
  }

  async run(id: string, command: string, { timeout }: { timeout: number }): Promise<string> {
    await this.#own(id)
    const { commands } = await this.#connect(id)
    const written = { stdout: '', stderr: '' }
    let isTooMuch = false
    const keep = (stream: keyof typeof written) => (data: string) => {
      isTooMuch ||= written.stdout.length + written.stderr.length + data.length > MAX_OUTPUT
      // E2B stops reading there, and throws it again from `wait`.
      if (isTooMuch) throw new Error('a command wrote too much in the space')
      written[stream] += data
    }
    const running = await commands.run(command, {
      background: true,
      // E2B would keep all of it.
      retainOutput: false,
      cwd: WORK_FOLDER,
      timeoutMs: timeout,
      // Nobody is there to answer.
      envs: { GIT_TERMINAL_PROMPT: '0', LANG: 'C.UTF-8' },
      onStdout: keep('stdout'),
      onStderr: keep('stderr'),
    })
    try {
      await running.wait()
      return written.stdout
    } catch (error) {
      if (isTooMuch) await running.kill()
      if (!(error instanceof CommandExitError)) throw error
      throw new CommandFailed(written.stderr, { cause: error })
    }
  }

  async writeFile(id: string, path: string, content: string): Promise<void> {
    await this.#own(id)
    const { files } = await this.#connect(id)
    await files.write(`${HOME}/${path}`, content)
  }

  async keepRunning(id: string): Promise<void> {
    // Someone paused it meanwhile: what follows would wake it up.
    if ((await this.#own(id)).state === 'paused') return
    try {
      await this.#e2b.setTimeout(id, STAYS_FOR, this.#connection)
      const { endAt } = await this.#e2b.getInfo(id, this.#connection)
      if (endAt.getTime() - this.#now() > STAYS_FOR / 2) return
    } catch (error) {
      if (error instanceof NotFoundError) throw new UnknownSpace(id, { cause: error })
      // Refused past the longest time a sandbox may run: what follows starts it again.
    }
    // E2B only lets a sandbox run for so long, an hour on a local one. A pause starts it over, and
    // what runs in it does not notice, but for the connections it had open.
    await this.pause(id)
    await this.#connect(id)
  }

  async pause(id: string): Promise<void> {
    await this.#own(id)
    await this.#e2b.pause(id, this.#connection)
  }

  async remove(id: string): Promise<void> {
    await this.#own(id)
    await this.#e2b.kill(id, this.#connection)
  }

  /** Other apps have sandboxes there too: Terminal must never touch them. */
  async #own(id: string): Promise<SandboxState> {
    const info = await this.#e2b.getInfo(id, this.#connection).catch((error: unknown) => {
      if (error instanceof NotFoundError) throw new UnknownSpace(id, { cause: error })
      return explain(error)
    })
    if (info.metadata.app !== OWNER.app) throw new UnknownSpace(id)
    return info
  }

  #connect(id: string) {
    return this.#withMemory(() =>
      this.#e2b.connect(id, { ...this.#connection, timeoutMs: STAYS_FOR }),
    )
  }

  async #withMemory<Result>(start: () => Promise<Result>): Promise<Result> {
    for (let left = MEMORY_TRIES; ; left -= 1) {
      try {
        return await start().catch(explain)
      } catch (error) {
        const isFull = error instanceof PlaceError && error.trouble === 'no-memory'
        if (!isFull || left === 0) throw error
        await this.#wait(MEMORY_WAIT)
      }
    }
  }
}

/** What E2B says when it cannot do its part, in the words of a place. */
function explain(error: unknown): never {
  if (error instanceof AuthenticationError) throw new PlaceError('key-refused', { cause: error })
  if (error instanceof Error) {
    // What `fetch` throws when nothing listens there.
    if (error instanceof TypeError && error.message === 'fetch failed') {
      throw new PlaceError('unreachable', { cause: error })
    }
    if (NO_MEMORY.test(error.message)) throw new PlaceError('no-memory', { cause: error })
  }
  throw error
}

const hasExited = ({ exitCode }: TerminalOfE2b) => exitCode !== undefined
