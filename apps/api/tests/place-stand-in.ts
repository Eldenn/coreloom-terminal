import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import {
  type Attachment,
  CommandFailed,
  type Place,
  type Size,
  type Space,
  SpaceAsleep,
  type Terminal,
  UnknownSpace,
  type Watcher,
} from '@coreloom-terminal/spaces'

const execute = promisify(execFile)
const GIT_HOST = 'https://git.test'

/** What a page looks at: the test plays the part of the program. */
export type FakeScreen = {
  id: string
  terminal: Terminal
  watcher: Watcher
  typed: string
  size: Size
  isLeft: boolean
}

/** Stands in for E2B: a space is a folder, where the commands really run, with the Git of this machine. */
export class FakePlace implements Place {
  readonly #root: string
  readonly spaces = new Map<string, Space>()
  readonly commands: string[] = []
  readonly screens: FakeScreen[] = []
  /** What the next call of a method throws, or waits for. */
  readonly before: Partial<Record<keyof Place, () => Promise<void>>> = {}
  #made = 0

  private constructor(root: string) {
    this.#root = root
  }

  static async start(): Promise<FakePlace> {
    return new FakePlace(await mkdtemp(path.join(tmpdir(), 'place-')))
  }

  async close(): Promise<void> {
    await rm(this.#root, { recursive: true })
  }

  /** A repository with one commit, or none. Returns its address. */
  async repository(name: string, { empty = false } = {}): Promise<string> {
    const folder = path.join(this.#root, 'platform', `${name}.git`)
    await execute('git', ['init', '--quiet', '--bare', '--initial-branch=main', folder])
    if (!empty) {
      const commit =
        'tree=$(git mktree </dev/null) && git update-ref refs/heads/main $(git commit-tree -m first $tree)'
      await execute('sh', ['-c', commit], { cwd: folder, env: this.#environment(this.#root) })
    }
    return `${GIT_HOST}/${name}`
  }

  home(id: string): string {
    return path.join(this.#root, id)
  }

  /** What someone does in the terminal of the space. */
  async type(id: string, command: string): Promise<string> {
    const { stdout } = await execute('sh', ['-c', command], {
      cwd: path.join(this.home(id), 'work'),
      env: this.#environment(this.home(id)),
    })
    return stdout
  }

  prepare = () => this.#first('prepare')

  async list(): Promise<Space[]> {
    await this.#first('list')
    return [...this.spaces.values()].map((space) => ({ ...space }))
  }

  async create(name: string, { tag }: { tag?: string } = {}): Promise<Space> {
    await this.#first('create')
    this.#made += 1
    const space: Space = {
      id: `box-${this.#made}`,
      name,
      state: 'running',
      createdAt: new Date(),
      ...(tag !== undefined && { tag }),
    }
    await mkdir(path.join(this.home(space.id), 'work'), { recursive: true })
    this.spaces.set(space.id, space)
    return space
  }

  async attach(id: string, terminal: Terminal, watcher: Watcher): Promise<Attachment> {
    await this.#first('attach')
    if (this.#own(id).state === 'paused') throw new SpaceAsleep(id)
    const { columns, rows } = watcher
    const screen = { id, terminal, watcher, typed: '', size: { columns, rows }, isLeft: false }
    this.screens.push(screen)
    return {
      write: (data) => {
        screen.typed += Buffer.from(data).toString()
      },
      resize: async (size) => {
        screen.size = size
      },
      detach: async () => {
        screen.isLeft = true
      },
    }
  }

  async wake(id: string): Promise<void> {
    await this.#first('wake')
    this.#own(id).state = 'running'
  }

  async run(id: string, command: string): Promise<string> {
    await this.#first('run')
    this.#own(id).state = 'running'
    this.commands.push(command)
    try {
      return await this.type(id, command)
    } catch (error) {
      const output = error instanceof Error && 'stderr' in error ? String(error.stderr) : ''
      throw new CommandFailed(output, { cause: error })
    }
  }

  async writeFile(id: string, name: string, content: string): Promise<void> {
    await this.#first('writeFile')
    this.#own(id).state = 'running'
    const file = path.join(this.home(id), name)
    await mkdir(path.dirname(file), { recursive: true })
    await writeFile(file, content)
  }

  async keepRunning(id: string): Promise<void> {
    await this.#first('keepRunning')
    this.#own(id)
  }

  async pause(id: string): Promise<void> {
    await this.#first('pause')
    this.#own(id).state = 'paused'
    for (const screen of this.screens) {
      if (screen.id === id && !screen.isLeft) screen.watcher.onEnd('lost')
    }
  }

  async remove(id: string): Promise<void> {
    await this.#first('remove')
    this.#own(id)
    this.spaces.delete(id)
  }

  async #first(method: keyof Place): Promise<void> {
    await this.before[method]?.()
  }

  #own(id: string): Space {
    const space = this.spaces.get(id)
    if (!space) throw new UnknownSpace(id)
    return space
  }

  #environment(home: string): NodeJS.ProcessEnv {
    return {
      PATH: process.env.PATH,
      HOME: home,
      GIT_TERMINAL_PROMPT: '0',
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_CONFIG_COUNT: '1',
      GIT_CONFIG_KEY_0: `url.${path.join(this.#root, 'platform')}/.insteadOf`,
      GIT_CONFIG_VALUE_0: `${GIT_HOST}/`,
      // Only for the first commits: a space has the identity of the person.
      ...(home === this.#root && {
        GIT_AUTHOR_NAME: 'Platform',
        GIT_AUTHOR_EMAIL: 'platform@git.test',
        GIT_COMMITTER_NAME: 'Platform',
        GIT_COMMITTER_EMAIL: 'platform@git.test',
      }),
    }
  }
}
