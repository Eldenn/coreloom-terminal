import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { type FakeLogto, startFakeLogto } from '@coreloom-auth/adonis/testing'
import { FakeGit } from '@coreloom-terminal/api/git-stand-in'
import { test as base, expect, type Page } from '@playwright/test'
import { run, stop, untilReady } from './server'

export { expect }

type Person = { sub: string; name: string; email: string }
type Platform = { git: FakeGit; certificate: string }

/**
 * For each worker, one Terminal with its stand-ins for Coreloom Auth and for a Git platform. For
 * each test, someone new.
 */
export const test = base.extend<
  { person: Person; git: FakeGit },
  { logto: FakeLogto; platform: Platform; terminalUrl: string }
>({
  logto: [
    // biome-ignore lint/correctness/noEmptyPattern: Playwright reads what a fixture needs there.
    async ({}, use) => {
      const logto = await startFakeLogto()
      await use(logto)
      await logto.close()
    },
    { scope: 'worker' },
  ],
  // Terminal only speaks HTTPS to a platform, so this one has a certificate, made for the occasion.
  platform: [
    // biome-ignore lint/correctness/noEmptyPattern: Playwright reads what a fixture needs there.
    async ({}, use) => {
      const folder = mkdtempSync(path.join(tmpdir(), 'terminal-e2e-'))
      const key = path.join(folder, 'key.pem')
      const certificate = path.join(folder, 'certificate.pem')
      execFileSync(
        'openssl',
        [
          ...['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1'],
          ...['-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost'],
          ...['-keyout', key, '-out', certificate],
        ],
        { stdio: 'pipe' },
      )
      const tls = { key: readFileSync(key, 'utf8'), cert: readFileSync(certificate, 'utf8') }
      const git = await new FakeGit(tls).start()
      await use({ git, certificate })
      git.close()
      rmSync(folder, { recursive: true })
    },
    { scope: 'worker' },
  ],
  git: async ({ platform: { git } }, use) => {
    git.reset()
    await use(git)
  },
  terminalUrl: [
    async ({ logto, platform }, use, worker) => {
      const PORT = String(44_100 + worker.parallelIndex)
      const url = `http://localhost:${PORT}`
      const server = run(['bin/server.js'], {
        PORT,
        APP_URL: url,
        OIDC_ISSUER: logto.issuer,
        OIDC_CLIENT_ID: logto.clientId,
        OIDC_CLIENT_SECRET: logto.clientSecret,
        NODE_EXTRA_CA_CERTS: platform.certificate,
      })
      await untilReady(`${url}/api/health`, server)
      await use(url)
      await stop(server)
    },
    { scope: 'worker' },
  ],
  baseURL: ({ terminalUrl }, use) => use(terminalUrl),
  person: [
    async ({ logto }, use) => {
      const sub = randomUUID()
      const person = { sub, name: 'Ada Lovelace', email: `${sub}@coreloom.test` }
      logto.person = { ...person, email_verified: true }
      await use(person)
    },
    { auto: true },
  ],
})

export async function signIn(page: Page, path = '/'): Promise<void> {
  await page.goto(path)
  await page.getByRole('link', { name: 'Continue with your Coreloom account' }).click()
  await expect(page.getByRole('heading', { name: 'Spaces', level: 1 })).toBeVisible()
}

type ElsewhereQuestion = { method: 'POST' | 'DELETE'; path: string; body?: object }

/** Asks the API as another tab would: the page knows nothing of it. */
export async function askElsewhere(page: Page, question: ElsewhereQuestion): Promise<void> {
  const status = await page.evaluate(async ({ method, path, body }) => {
    const headers = { Accept: 'application/json', 'Content-Type': 'application/json' }
    return (await fetch(path, { method, headers, body: body && JSON.stringify(body) })).status
  }, question)
  expect(status).toBe(question.method === 'POST' ? 201 : 204)
}

/** The ids of the repositories of whoever is signed in, by address. */
export async function repositoryIds(page: Page): Promise<number[]> {
  return page.evaluate(async () => {
    const { repositories } = await (await fetch('/api/repositories')).json()
    return repositories.map(({ id }: { id: number }) => id)
  })
}
