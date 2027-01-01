// The trial, on spaces that are terminals of this machine: E2B needs a machine that CI does not have.
import { type ChildProcess, spawn } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import {
  type Attachment,
  attachCommand,
  type Space,
  type Terminal,
  TMUX_CONFIG,
  UnknownSpace,
  type Watcher,
} from '@coreloom-terminal/spaces'
import { createTrial } from '../src/server.ts'

type LocalSpace = Space & { folder: string; screens: Set<ChildProcess> }
const spaces = new Map<string, LocalSpace>()

function find(id: string): LocalSpace {
  const space = spaces.get(id)
  if (!space) throw new UnknownSpace(id)
  return space
}
const environment = ({ folder }: LocalSpace) => ({
  PATH: process.env.PATH,
  HOME: folder,
  TMUX_TMPDIR: folder,
  TERM: 'xterm-256color',
  LANG: 'C.UTF-8',
  PS1: '$ ',
})
/** What a space loses with its machine: every screen, and nothing else. */
const dropScreens = ({ screens }: LocalSpace) => {
  for (const screen of screens) screen.kill('SIGKILL')
}

const server = createTrial({
  list: async () =>
    [...spaces.values()].map(({ id, name, state, createdAt }) => ({ id, name, state, createdAt })),
  async create(name) {
    const folder = mkdtempSync(path.join(tmpdir(), 'space-'))
    writeFileSync(path.join(folder, '.tmux.conf'), TMUX_CONFIG.join('\n'))
    // Ubuntu on WSL greets each new home, and pushes what the tests wait for off the screen.
    writeFileSync(path.join(folder, '.hushlogin'), '')
    const space = {
      id: path.basename(folder),
      name,
      state: 'running',
      createdAt: new Date(),
    } as const
    spaces.set(space.id, { ...space, folder, screens: new Set() })
    return space
  },
  async wake(id) {
    find(id).state = 'running'
  },
  async attach(
    id: string,
    { name }: Terminal,
    { columns, rows, onData, onEnd }: Watcher,
  ): Promise<Attachment> {
    const space = find(id)
    const command = `stty cols ${columns} rows ${rows}; ${attachCommand({ name, program: 'echo welcome' }, space.folder)}`
    const screen = spawn('script', ['--quiet', '--command', command, '/dev/null'], {
      env: environment(space),
    })
    let left = false
    space.screens.add(screen)
    screen.stdout.on('data', onData)
    screen.once('exit', (_, signal) => {
      space.screens.delete(screen)
      if (!left) onEnd(signal ? 'lost' : 'closed')
    })
    return {
      write: (data) => void screen.stdin.write(data),
      resize: async () => {},
      detach: async () => {
        left = true
        screen.kill('SIGKILL')
      },
    }
  },
  async pause(id) {
    const space = find(id)
    space.state = 'paused'
    dropScreens(space)
  },
  async remove(id) {
    const space = find(id)
    dropScreens(space)
    spawn('tmux', ['kill-server'], { env: environment(space) })
    spaces.delete(id)
  },
})
server.listen(4401, '127.0.0.1')
