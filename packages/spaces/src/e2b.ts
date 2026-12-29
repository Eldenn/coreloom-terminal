// The spaces are the sandboxes of E2B, on this machine. No other file knows about E2B.
import {
  type BuildOptions,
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
import { type Attachment, type Place, type Space, UnknownSpace, type Watcher } from './place.ts'
import { attachCommand } from './session.ts'
import {
  BASE,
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

/** What a space must not reach: the network around this machine. */
export const PRIVATE_NETWORKS = [
  '10.0.0.0/8',
  '100.64.0.0/10',
  '169.254.0.0/16',
  '172.16.0.0/12',
  '192.168.0.0/16',
]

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

type Build = Omit<BuildOptions, 'alias'>

/** The parts of E2B in use, so that the tests can stand in for them. */
export type E2b = {
  create(template: string, options: SandboxOpts): Promise<{ sandboxId: string }>
  connect(id: string, options: SandboxConnectOpts): Promise<{ pty: Pty }>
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
})

export class E2bPlace implements Place {
  readonly #connection: ConnectionOpts
  readonly #program: string
  readonly #e2b: E2b
  readonly #now: () => number

  constructor(
    settings: E2bSettings,
    {
      program = 'claude',
      e2b = E2B,
      now = Date.now,
    }: { program?: string; e2b?: E2b; now?: () => number } = {},
  ) {
    this.#connection = settings
    this.#program = program
    this.#e2b = e2b
    this.#now = now
  }

  async prepare(onLog: (line: string) => void): Promise<void> {
    if (await this.#isBuilt()) return
    const template = Template()
      .fromTemplate(BASE)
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
    if (!(await this.#e2b.templateExists(TEMPLATE_NAME, this.#connection))) return false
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
    while (pages.hasNext) spaces.push(...(await pages.nextItems()).map(spaceOf))
    return spaces.sort((one, other) => one.createdAt.getTime() - other.createdAt.getTime())
  }

  async create(name: string): Promise<Space> {
    const createdAt = new Date(this.#now())
    const { sandboxId } = await this.#e2b.create(TEMPLATE_NAME, {
      ...this.#connection,
      timeoutMs: STAYS_FOR,
      // Its age starts again each time it wakes up: ours does not.
      metadata: { ...OWNER, name, createdAt: createdAt.toISOString() },
      network: { denyOut: PRIVATE_NETWORKS },
      lifecycle: { onTimeout: 'pause', autoResume: false },
    })
    return { id: sandboxId, name, state: 'running', createdAt }
  }

  async attach(id: string, watcher: Watcher): Promise<Attachment> {
    await this.#own(id)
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
    type(Buffer.from(`${attachCommand(this.#program, WORK_FOLDER)}\n`))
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

  async keepRunning(id: string): Promise<void> {
    await this.#own(id)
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
  async #own(id: string): Promise<void> {
    const info = await this.#e2b.getInfo(id, this.#connection).catch((error: unknown) => {
      if (error instanceof NotFoundError) throw new UnknownSpace(id, { cause: error })
      throw error
    })
    if (info.metadata.app !== OWNER.app) throw new UnknownSpace(id)
  }

  #connect(id: string) {
    return this.#e2b.connect(id, { ...this.#connection, timeoutMs: STAYS_FOR })
  }
}

const hasExited = ({ exitCode }: TerminalOfE2b) => exitCode !== undefined
