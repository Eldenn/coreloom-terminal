// Tries on the real E2B of this machine what the tests can only try on a stand-in. It makes a space
// of its own, and removes it at the end.
import { createServer } from 'node:http'
import { networkInterfaces } from 'node:os'
import { E2bPlace, settingsFrom } from './e2b.ts'
import type { Attachment, Terminal } from './place.ts'
import { endCommand } from './session.ts'
import { PLAYWRIGHT, RESOURCES } from './template.ts'

const place = new E2bPlace(settingsFrom(process.env))
const wait = (duration: number) => new Promise((resolve) => setTimeout(resolve, duration))

async function look(id: string, terminal: Terminal = { name: 'agent', program: 'bash' }) {
  let shown = ''
  const attachment: Attachment = await place.attach(id, terminal, {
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
  await step('a shell opens beside it, and ends alone', async () => {
    const shell = { name: 'shell-1' }
    const screen = await look(id, shell)
    screen.type('echo "<$KEPT-$((1 + 1))>"')
    await screen.see(/<-2>/)
    await place.run(id, endCommand(shell.name), { timeout: 10_000 })
    await screen.see(/\[closed\]/)
    const agent = await look(id)
    await agent.see(/<still-42>/)
    await agent.leave()
    return undefined
  })
  await step('it goes on after a pause', async () => {
    await place.pause(id)
    await place.wake(id)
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
  await step('it has room for the packages of a repository', async () => {
    const screen = await look(id)
    screen.type('clear; df -m --output=avail ~ | awk \'NR==2 { print "free:" $1 "MB" }\'')
    const free = await screen.see(/free:\d+MB/)
    await screen.leave()
    // The tools of the image take their part of what is asked. Without the setting of the README, E2B
    // leaves almost nothing.
    if (Number.parseInt(free.slice(5), 10) < RESOURCES.minFreeDiskMb / 2) throw new Error(free)
    return free
  })
  await step('PostgreSQL and a browser work', async () => {
    const screen = await look(id)
    screen.type(
      `clear; initdb -D /tmp/pg -U test > /dev/null && pg_ctl -D /tmp/pg -o '-k /tmp' -l /tmp/pg.log -w start > /dev/null && psql -h localhost -U test postgres -Atc "select 'database:' || 6 * 7"`,
    )
    await screen.see(/database:42/)
    screen.type(
      `clear; npx --yes playwright@${PLAYWRIGHT} screenshot about:blank /tmp/page.png > /dev/null && echo "browser:$((6 * 7))"`,
    )
    await screen.see(/browser:42/, 40)
    screen.type('pg_ctl -D /tmp/pg stop > /dev/null; rm -rf /tmp/pg')
    await screen.leave()
    return undefined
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
    // All at once: each refusal takes the whole wait, and Docker gives a machine many addresses.
    screen.type(
      `clear; for host in ${hosts.join(' ')}; do (curl -s -m 5 http://$host:${address.port} | grep -q neighbor && echo "rea"ched:$host) & done; wait; echo "all":tried`,
    )
    const answer = await screen.see(/reached:[\d.]+|all:tried/)
    if (answer !== 'all:tried') throw new Error(`it reached this machine at ${answer}`)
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
