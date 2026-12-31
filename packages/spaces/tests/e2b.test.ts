import { NotFoundError } from 'e2b'
import { beforeEach, expect, test, vi } from 'vitest'
import { type E2b, E2bPlace, PRIVATE_NETWORKS, STAYS_FOR, settingsFrom } from '../src/e2b.ts'
import { UnknownSpace } from '../src/place.ts'
import { TEMPLATE_NAME } from '../src/template.ts'

const NOW = Date.parse('2026-12-29T06:00:00Z')
const OURS = { app: 'coreloom-terminal', name: 'Crew', createdAt: '2026-12-28T10:00:00.000Z' }

const oneOf = <Item>(items: Item[]) => {
  let hasNext = true
  return {
    get hasNext() {
      return hasNext
    },
    nextItems: async () => {
      hasNext = false
      return items
    },
  }
}

function setUp() {
  let end: { resolve: () => void; reject: (error: Error) => void } | undefined
  const terminal: { pid: number; exitCode: number | undefined; wait(): Promise<void> } = {
    pid: 7,
    exitCode: undefined,
    wait: () =>
      new Promise<void>((resolve, reject) => {
        end = { resolve, reject }
      }),
  }
  const pty = {
    create: vi.fn(async () => terminal),
    sendInput: vi.fn(async (_pid: number, _data: Uint8Array): Promise<void> => {}),
    resize: vi.fn(async () => {}),
    kill: vi.fn(async () => true),
  }
  const info: Awaited<ReturnType<E2b['getInfo']>> = {
    sandboxId: 'one',
    metadata: OURS,
    state: 'running',
    startedAt: new Date(NOW),
    endAt: new Date(NOW + STAYS_FOR),
  }
  const e2b = {
    create: vi.fn(async () => ({ sandboxId: 'one' })),
    connect: vi.fn(async () => ({ pty })),
    list: vi.fn(() => oneOf([info])),
    getInfo: vi.fn(async () => info),
    setTimeout: vi.fn(async (): Promise<void> => {}),
    pause: vi.fn(async () => true),
    kill: vi.fn(async () => true),
    templateExists: vi.fn(async () => true),
    listTemplates: vi.fn(() => oneOf([{ names: [`team/${TEMPLATE_NAME}`], buildStatus: 'ready' }])),
    buildTemplate: vi.fn(async () => {}),
  }
  const place = new E2bPlace(
    { apiKey: 'key', apiUrl: 'http://localhost:13000' },
    { e2b, now: () => NOW },
  )
  return { place, e2b, pty, info, terminal, end: () => end }
}

let all: ReturnType<typeof setUp>
beforeEach(() => {
  all = setUp()
})
const watcher = () => ({ columns: 100, rows: 30, onData: vi.fn(), onEnd: vi.fn() })

test('a space pauses by itself, keeps its name, and cannot reach the local network', async () => {
  const { place, e2b } = all
  const space = await place.create('Crew')
  expect(space).toEqual({ id: 'one', name: 'Crew', state: 'running', createdAt: new Date(NOW) })
  expect(e2b.create).toHaveBeenCalledWith(
    TEMPLATE_NAME,
    expect.objectContaining({
      apiKey: 'key',
      apiUrl: 'http://localhost:13000',
      lifecycle: { onTimeout: 'pause', autoResume: false },
      network: { denyOut: PRIVATE_NETWORKS },
      metadata: expect.objectContaining({ app: 'coreloom-terminal', name: 'Crew' }),
    }),
  )
})

test('lists its own spaces only, with the date they were made', async () => {
  const { place, e2b } = all
  expect(await place.list()).toEqual([
    { id: 'one', name: 'Crew', state: 'running', createdAt: new Date(OURS.createdAt) },
  ])
  expect(e2b.list).toHaveBeenCalledWith(
    expect.objectContaining({
      query: { metadata: { app: 'coreloom-terminal' }, state: ['running', 'paused'] },
    }),
  )
})

test('never touches the sandbox of another app', async () => {
  const { place, e2b, info } = all
  info.metadata = { app: 'coreloom-uml' }
  for (const attempt of [
    () => place.attach('one', watcher()),
    () => place.keepRunning('one'),
    () => place.pause('one'),
    () => place.remove('one'),
  ]) {
    await expect(attempt()).rejects.toThrow(UnknownSpace)
  }
  for (const operation of [e2b.connect, e2b.setTimeout, e2b.pause, e2b.kill]) {
    expect(operation).not.toHaveBeenCalled()
  }
})

test('says when a space is gone', async () => {
  const { place, e2b } = all
  e2b.getInfo.mockRejectedValue(new NotFoundError('gone'))
  await expect(place.attach('one', watcher())).rejects.toThrow(UnknownSpace)
})

test('opens the terminal, sends what is typed in order, and leaves it running', async () => {
  const { place, pty } = all
  const attachment = await place.attach('one', watcher())
  expect(pty.create).toHaveBeenCalledWith(
    expect.objectContaining({ cols: 100, rows: 30, timeoutMs: 0 }),
  )
  attachment.write(Buffer.from('a'))
  attachment.write(Buffer.from('b'))
  await vi.waitFor(() => {
    const sent = pty.sendInput.mock.calls.map(([, data]) => Buffer.from(data).toString())
    expect(sent[0]).toMatch(/^exec tmux new-session -A .*claude.*\n$/)
    expect(sent.slice(1).join('')).toBe('ab')
  })
  await attachment.resize({ columns: 50, rows: 20 })
  expect(pty.resize).toHaveBeenCalledWith(7, { cols: 50, rows: 20 })
  await attachment.detach()
  expect(pty.kill).toHaveBeenCalledWith(7)
})

test('tells a lost connection from a terminal that ended', async () => {
  const lost = watcher()
  await all.place.attach('one', lost)
  all.end()?.reject(new Error('the stream was cut'))
  await vi.waitFor(() => expect(lost.onEnd).toHaveBeenCalledExactlyOnceWith('lost'))

  const closed = watcher()
  await all.place.attach('one', closed)
  all.terminal.exitCode = 1
  all.end()?.reject(new Error('exit status 1'))
  await vi.waitFor(() => expect(closed.onEnd).toHaveBeenCalledExactlyOnceWith('closed'))

  const left = watcher()
  const attachment = await all.place.attach('one', left)
  await attachment.detach()
  all.end()?.reject(new Error('killed'))
  await new Promise((resolve) => setTimeout(resolve))
  expect(left.onEnd).not.toHaveBeenCalled()
})

test('puts off the pause, and starts the space over once E2B refuses to', async () => {
  const { place, e2b, info } = all
  await place.keepRunning('one')
  expect(e2b.setTimeout).toHaveBeenCalledWith('one', STAYS_FOR, expect.anything())
  expect(e2b.pause).not.toHaveBeenCalled()

  // It answers well, but the end does not move.
  info.endAt = new Date(NOW + 60_000)
  await place.keepRunning('one')
  expect(e2b.pause).toHaveBeenCalledTimes(1)
  expect(e2b.connect).toHaveBeenCalledTimes(1)

  // Or it says no.
  e2b.setTimeout.mockRejectedValueOnce(new Error('longer than allowed'))
  await place.keepRunning('one')
  expect(e2b.pause).toHaveBeenCalledTimes(2)
  expect(e2b.connect).toHaveBeenCalledTimes(2)
})

test('builds the image once, and again when the build before had failed', async () => {
  const { place, e2b } = all
  await place.prepare(() => {})
  expect(e2b.buildTemplate).not.toHaveBeenCalled()

  e2b.listTemplates.mockReturnValueOnce(oneOf([{ names: [TEMPLATE_NAME], buildStatus: 'error' }]))
  await place.prepare(() => {})
  e2b.templateExists.mockResolvedValueOnce(false)
  await place.prepare(() => {})
  expect(e2b.buildTemplate).toHaveBeenCalledTimes(2)
  expect(e2b.buildTemplate).toHaveBeenLastCalledWith(
    expect.anything(),
    TEMPLATE_NAME,
    expect.objectContaining({ cpuCount: 2, memoryMB: 4096, minFreeDiskMb: 20_480 }),
  )
})

test('says which setting is missing', () => {
  expect(() => settingsFrom({})).toThrow('E2B_API_KEY is missing')
  expect(settingsFrom({ E2B_API_KEY: 'key', E2B_API_URL: '' })).toEqual({ apiKey: 'key' })
})
