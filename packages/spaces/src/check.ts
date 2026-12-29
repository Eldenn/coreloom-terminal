// Tries on the real E2B of this machine what the tests can only try on a stand-in. It makes a space
// of its own, and removes it at the end.
import { createServer } from 'node:http'
import { networkInterfaces } from 'node:os'
import { E2bPlace, settingsFrom } from './e2b.ts'
import type { Attachment } from './place.ts'

const place = new E2bPlace(settingsFrom(process.env), { program: 'bash' })
const wait = (duration: number) => new Promise((resolve) => setTimeout(resolve, duration))

async function look(id: string) {
  let shown = ''
  const attachment: Attachment = await place.attach(id, {
    columns: 120,
    rows: 40,
    onData: (data) => {
      shown += Buffer.from(data).toString('utf8')
    },
    onEnd: (reason) => {
      shown += `[${reason}]`
    },
  })
  return {
    type: (command: string) => attachment.write(Buffer.from(`${command}\r`)),
    leave: () => attachment.detach(),
    async see(expected: RegExp, seconds = 20): Promise<string> {
      for (let left = seconds * 10; left > 0; left -= 1) {
        const [found] = expected.exec(shown) ?? []
        if (found) return found
        await wait(100)
      }
      throw new Error(
        `${expected} never came. The screen got: ${JSON.stringify(shown.slice(-600))}`,
      )
    },
  }
}

let failures = 0
async function step(name: string, run: () => Promise<string | undefined>): Promise<void> {
  const start = performance.now()
  try {
    const detail = await run()
    const duration = Math.round(performance.now() - start)
    console.log(`ok    ${name} (${duration} ms)${detail ? `: ${detail}` : ''}`)
  } catch (error) {
    failures += 1
    console.log(`FAIL  ${name}: ${error instanceof Error ? error.message : error}`)
  }
}

console.log('The image comes first. Building it takes a few minutes the first time.')
await place.prepare(console.log)
const { id } = await place.create('check')
// What a space must not reach: this machine, by each of its addresses.
const neighbor = createServer((_, response) => response.end('neighbor')).listen(0, '0.0.0.0')
await new Promise((resolve) => neighbor.once('listening', resolve))

try {
  // The answers are computed, so that a command is never taken for its own answer.
  await step('the terminal opens', async () => {
    const screen = await look(id)
    screen.type('KEPT=still-$((40 + 2)); echo "<$KEPT>"')
    await screen.see(/<still-42>/)
    await screen.leave()
    return undefined
  })
  await step('it is found again as it was left', async () => {
    const screen = await look(id)
    await screen.see(/<still-42>/)
    await screen.leave()
    return undefined
  })
  await step('it goes on after a pause', async () => {
    await place.pause(id)
    const screen = await look(id)
    screen.type('echo "again:$KEPT"')
    await screen.see(/again:still-42/)
    await screen.leave()
    return undefined
  })
  await step('the pause can be put off', async () => {
    await place.keepRunning(id)
    return undefined
  })
  await step('Claude Code is there', async () => {
    const screen = await look(id)
    screen.type('clear; claude --version')
    const version = await screen.see(/\d+\.\d+\.\d+ \(Claude Code\)/)
    await screen.leave()
    return version
  })
  await step('it reaches the internet', async () => {
    const screen = await look(id)
    screen.type('curl -s -m 15 -o /dev/null -w "github:%{http_code}\\n" https://api.github.com/zen')
    await screen.see(/github:200/)
    await screen.leave()
    return undefined
  })
  await step('it does not reach the network around this machine', async () => {
    const address = neighbor.address()
    if (address === null || typeof address === 'string') throw new Error('nothing to reach')
    const hosts = Object.values(networkInterfaces())
      .flatMap((addresses) => addresses ?? [])
      .filter(({ family, internal }) => family === 'IPv4' && !internal)
      .map(({ address: host }) => host)
    const screen = await look(id)
    for (const [index, host] of hosts.entries()) {
      screen.type(
        `curl -s -m 5 http://${host}:${address.port} | grep -q neighbor && echo "${index}:rea"ched || echo "${index}:ref"used`,
      )
      const answer = await screen.see(new RegExp(`${index}:(reached|refused)`))
      if (answer.endsWith('reached')) throw new Error(`it reached this machine at ${host}`)
    }
    await screen.leave()
    return hosts.join(', ')
  })
} finally {
  neighbor.close()
  await step('the space is removed', async () => {
    await place.remove(id)
    return undefined
  })
}
console.log(failures === 0 ? 'Everything works.' : `${failures} failed.`)
process.exitCode = failures === 0 ? 0 : 1
