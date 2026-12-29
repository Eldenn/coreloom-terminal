import '@xterm/xterm/css/xterm.css'
import './style.css'
import { FitAddon } from '@xterm/addon-fit'
import { Terminal } from '@xterm/xterm'
import type { Status } from '../src/bridge.ts'
import { language, texts } from './texts.ts'

type ListedSpace = { id: string; name: string; state: 'running' | 'paused' }

function find<Kind extends HTMLElement>(id: string, kind: new () => Kind): Kind {
  const element = document.getElementById(id)
  if (!(element instanceof kind)) throw new Error(`#${id} is missing`)
  return element
}
const form = find('create', HTMLFormElement)
const nameField = find('name', HTMLInputElement)
const list = find('spaces', HTMLUListElement)
const status = find('status', HTMLParagraphElement)
const screen = find('terminal', HTMLElement)

document.documentElement.lang = language
for (const element of document.querySelectorAll<HTMLElement>('[data-text]')) {
  if (element.dataset.text === 'name' || element.dataset.text === 'create') {
    element.textContent = texts[element.dataset.text]
  }
}
document.querySelector('nav')?.setAttribute('aria-label', texts.spaces)
screen.setAttribute('aria-label', texts.terminal)

let opened: { id: string; close(): void } | undefined

async function ask(address: string, options?: RequestInit) {
  const response = await fetch(`/api/spaces${address}`, options)
  if (!response.ok) throw new Error(`${response.status}`)
  return response.status === 204 ? undefined : response.json()
}

/** Runs what a button does. A failure is said, never silent. */
async function run(action: () => Promise<void>) {
  try {
    await action()
  } catch {
    status.textContent = texts.error
  }
}

function button(label: string, text: string, action: () => Promise<void>) {
  const element = document.createElement('button')
  element.type = 'button'
  element.textContent = text
  element.setAttribute('aria-label', label)
  element.addEventListener('click', () => run(action))
  return element
}

async function refresh() {
  const spaces: ListedSpace[] = await ask('')
  list.replaceChildren(
    ...spaces.map(({ id, name, state }) => {
      const item = document.createElement('li')
      const label = state === 'paused' ? `${name} (${texts.paused})` : name
      const open = button(label, label, async () => show(id))
      if (opened?.id === id) open.setAttribute('aria-current', 'true')
      const pause = button(texts.pause(name), '⏸', async () => {
        leave(id)
        await ask(`/${id}/pause`, { method: 'POST' })
        await refresh()
      })
      pause.hidden = state === 'paused'
      const remove = button(texts.remove(name), '✕', async () => {
        if (!confirm(texts.confirm(name))) return
        leave(id)
        await ask(`/${id}`, { method: 'DELETE' })
        await refresh()
      })
      item.append(open, pause, remove)
      return item
    }),
  )
}

function leave(id?: string) {
  if (!opened || (id && opened.id !== id)) return
  opened.close()
  opened = undefined
  status.textContent = texts.pick
}

function show(id: string) {
  leave()
  status.textContent = texts.opening
  const terminal = new Terminal({
    fontFamily: 'ui-monospace, "Cascadia Code", Menlo, Consolas, monospace',
    fontSize: 14,
    theme: { background: '#0b0f14' },
    // Its history is in the space, not here.
    scrollback: 0,
    screenReaderMode: true,
  })
  const fit = new FitAddon()
  terminal.loadAddon(fit)
  terminal.open(screen)
  const socket = new WebSocket(`/api/spaces/${id}/terminal`)
  socket.binaryType = 'arraybuffer'
  const sendSize = () => {
    fit.fit()
    if (socket.readyState !== WebSocket.OPEN) return
    socket.send(JSON.stringify({ columns: terminal.cols, rows: terminal.rows }))
  }
  const resized = new ResizeObserver(sendSize)
  resized.observe(screen)
  const encoder = new TextEncoder()
  const send = (data: Uint8Array<ArrayBuffer>) => {
    if (socket.readyState === WebSocket.OPEN) socket.send(data)
  }
  terminal.onData((text) => send(encoder.encode(text)))
  terminal.onBinary((text) => send(Uint8Array.from(text, (one) => one.charCodeAt(0))))

  socket.addEventListener('open', sendSize)
  socket.addEventListener('message', ({ data }) => {
    if (typeof data !== 'string') return terminal.write(new Uint8Array(data))
    const { status: current }: { status: Status } = JSON.parse(data)
    status.textContent = texts[current]
    if (current === 'connected') {
      terminal.focus()
      run(refresh)
    }
  })
  opened = {
    id,
    close() {
      resized.disconnect()
      socket.close()
      terminal.dispose()
    },
  }
  history.replaceState(null, '', `#${id}`)
}

form.addEventListener('submit', (event) => {
  event.preventDefault()
  run(async () => {
    status.textContent = texts.starting
    const { id }: ListedSpace = await ask('', {
      method: 'POST',
      body: JSON.stringify({ name: nameField.value }),
    })
    form.reset()
    show(id)
    await refresh()
  })
})

status.textContent = texts.pick
run(async () => {
  await refresh()
  // Reloading the page comes back to the same terminal.
  const id = location.hash.slice(1)
  if (id) show(id)
})
