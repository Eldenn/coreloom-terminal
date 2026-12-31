import { type ChildProcess, spawn } from 'node:child_process'
import { once } from 'node:events'
import path from 'node:path'

export const API = path.resolve(import.meta.dirname, '../../api/build')

const SETTINGS = {
  NODE_ENV: 'production',
  LOG_LEVEL: 'warn',
  HOST: 'localhost',
  PORT: '44100',
  APP_KEY: 'only-for-tests-only-for-tests-only',
  APP_URL: 'http://localhost:44100',
  DB_URL: process.env.DB_URL ?? 'postgres://terminal:terminal@127.0.0.1:5435/terminal_test',
  OIDC_ISSUER: 'http://localhost:1/oidc',
  OIDC_CLIENT_ID: 'terminal',
  OIDC_CLIENT_SECRET: 'only-for-tests',
}

type Settings = Partial<typeof SETTINGS> & {
  /** The file of a certificate to trust. */
  NODE_EXTRA_CA_CERTS?: string
}

/** Runs a file of the built API, as the image does. */
export function run(args: string[], settings: Settings = {}): ChildProcess {
  return spawn(process.execPath, args, {
    cwd: API,
    env: { PATH: process.env.PATH, ...SETTINGS, ...settings },
    stdio: 'inherit',
  })
}

/**
 * On WSL, a port where nothing listens yet never answers: each attempt has its own limit.
 * Stops waiting when the process ends first: it said why.
 */
export async function untilReady(url: string, server: ChildProcess): Promise<void> {
  for (let attempt = 0; attempt < 100 && server.exitCode === null; attempt++) {
    const response = await fetch(url, { signal: AbortSignal.timeout(500) }).catch(() => undefined)
    if (response?.ok) return
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error(`${url} never answered`)
}

export async function stop(server: ChildProcess): Promise<void> {
  if (server.exitCode !== null) return
  const ended = once(server, 'exit')
  server.kill()
  await ended
}
