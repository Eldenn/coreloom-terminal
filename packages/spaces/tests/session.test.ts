// On the real tmux: it is what makes a terminal outlive whoever looks at it.
import { type ChildProcess, execFileSync, spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { attachCommand, endCommand, TMUX_CONFIG } from '../src/session.ts'

let folder: string
let screens: ChildProcess[]

beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), 'terminal-'))
  writeFileSync(path.join(folder, '.tmux.conf'), TMUX_CONFIG.join('\n'))
  screens = []
})
afterEach(() => {
  for (const screen of screens) screen.kill('SIGKILL')
  // Not every test starts one.
  spawnSync('tmux', ['kill-server'], { env: environment(), stdio: 'ignore' })
  rmSync(folder, { recursive: true })
})

const environment = () => ({
  PATH: process.env.PATH,
  HOME: folder,
  TMUX_TMPDIR: folder,
  TERM: 'xterm-256color',
  LANG: 'C.UTF-8',
})

function look(program?: string, name = 'agent') {
  const command = `stty cols 80 rows 24; ${attachCommand({ name, ...(program && { program }) }, folder)}`
  const screen = spawn('script', ['--quiet', '--command', command, '/dev/null'], {
    env: environment(),
  })
  screens.push(screen)
  let shown = ''
  screen.stdout.setEncoding('utf8').on('data', (text) => {
    shown += text
  })
  return { screen, type: (text: string) => screen.stdin.write(text), shown: () => shown }
}

test('what runs goes on when nobody looks, and is drawn again for whoever comes back', async () => {
  const first = look('echo "started $$"; cat')
  await expect.poll(first.shown, { timeout: 5_000 }).toMatch(/started \d+/)
  const [started = ''] = first.shown().match(/started \d+/) ?? []
  first.type('typed before leaving\r')
  await expect.poll(first.shown).toContain('typed before leaving')
  first.screen.kill('SIGKILL')

  const second = look('echo "started $$"; cat')
  await expect.poll(second.shown, { timeout: 5_000 }).toContain('typed before leaving')
  // The same program, and not a new one.
  expect(second.shown()).toContain(started)
})

test('a shell follows the program, so that a space is never stuck', async () => {
  const { type, shown } = look('echo over')
  await expect.poll(shown, { timeout: 5_000 }).toContain('over')
  type('echo $((40 + 2))\r')
  await expect.poll(shown, { timeout: 5_000 }).toContain('42')
})

test('a shell beside the agent is another terminal, and ends alone', async () => {
  const agent = look('echo "agent $((40 + 2))"; cat')
  await expect.poll(agent.shown, { timeout: 5_000 }).toContain('agent 42')
  const shell = look(undefined, 'shell-1')
  const other = look(undefined, 'shell-10')
  for (const { type, shown } of [shell, other]) {
    type('echo "shell $((1 + 1))"\r')
    await expect.poll(shown, { timeout: 5_000 }).toContain('shell 2')
  }
  expect(agent.shown()).not.toContain('shell 2')

  const end = () => execFileSync('sh', ['-c', endCommand('shell-1')], { env: environment() })
  const ended = once(shell.screen, 'exit')
  end()
  await ended
  // It is over already.
  end()
  const left = execFileSync('tmux', ['list-sessions', '-F', '#S'], { env: environment() })
  expect(left.toString().split('\n').filter(Boolean).sort()).toEqual(['agent', 'shell-10'])
})

test('a name that could be a command is refused', () => {
  expect(() => attachCommand({ name: 'a; rm' }, folder)).toThrow('cannot name a terminal')
  expect(() => endCommand("a'")).toThrow('cannot name a terminal')
})

test('tmux accepts every line of its configuration', () => {
  for (const line of TMUX_CONFIG) {
    const file = path.join(folder, 'one.conf')
    writeFileSync(file, line)
    execFileSync('tmux', ['-f', '/dev/null', 'new-session', '-d', ';', 'source-file', file], {
      env: environment(),
    })
  }
})
