import { EventEmitter } from 'node:events'
import type { Terminal, Watcher } from '@coreloom-terminal/spaces'
import { expect, test, vi } from 'vitest'
import { bridge, readSize } from '../src/bridge.ts'

class FakeBrowser extends EventEmitter {
  readonly OPEN = 1
  readyState = 1
  readonly sent: string[] = []
  send(data: string | Uint8Array) {
    this.sent.push(typeof data === 'string' ? data : `bytes:${Buffer.from(data)}`)
  }
  close(): void {
    if (this.readyState !== 1) return
    this.readyState = 3
    this.emit('close')
  }
  statuses = () =>
    this.sent.filter((one) => one.startsWith('{')).map((one) => JSON.parse(one).status)
}

function setUp(attach?: (watcher: Watcher) => void) {
  const browser = new FakeBrowser()
  const watchers: Watcher[] = []
  const terminal = { write: vi.fn(), resize: vi.fn(async () => {}), detach: vi.fn(async () => {}) }
  const place = {
    attach: async (_id: string, _terminal: Terminal, watcher: Watcher) => {
      watchers.push(watcher)
      attach?.(watcher)
      return terminal
    },
  }
  const done = bridge(place, 'one', browser, {
    retries: 2,
    wait: 1,
  })
  return { browser, watchers, terminal, done }
}

test('passes what is shown and what is typed, then leaves the terminal running', async () => {
  const { browser, watchers, terminal, done } = setUp()
  await vi.waitFor(() => expect(browser.statuses()).toEqual(['connected']))
  watchers[0]?.onData(Buffer.from('hello'))
  expect(browser.sent).toContain('bytes:hello')
  browser.emit('message', Buffer.from('ls\r'), true)
  expect(terminal.write).toHaveBeenCalledWith(Buffer.from('ls\r'))
  browser.close()
  await done
  expect(terminal.detach).toHaveBeenCalledOnce()
})

test('gets the terminal back after a lost connection, at the size of the screen', async () => {
  const { browser, watchers, done } = setUp()
  await vi.waitFor(() => expect(watchers).toHaveLength(1))
  browser.emit('message', Buffer.from('{"columns":120,"rows":40}'), false)
  watchers[0]?.onEnd('lost')
  await vi.waitFor(() => {
    expect(browser.statuses()).toEqual(['connected', 'reconnecting', 'connected'])
  })
  expect(watchers[1]).toMatchObject({ columns: 120, rows: 40 })
  watchers[1]?.onEnd('closed')
  await done
  expect(browser.statuses().at(-1)).toBe('closed')
  expect(browser.readyState).toBe(3)
})

test('gives up on a space that never answers', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const { browser, watchers, done } = setUp(() => {
    throw new Error('no answer')
  })
  await done
  expect(watchers).toHaveLength(3)
  expect(browser.statuses().at(-1)).toBe('failed')
})

test('only accepts the size of a real screen', () => {
  expect(readSize('{"columns":80,"rows":24}')).toEqual({ columns: 80, rows: 24 })
  for (const wrong of ['', '{}', '{"columns":0,"rows":24}', '{"columns":80.5,"rows":24}', 'null']) {
    expect(readSize(wrong)).toBeUndefined()
  }
  expect(readSize('{"columns":80,"rows":100000}')).toBeUndefined()
})
