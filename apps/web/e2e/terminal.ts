import { randomUUID } from 'node:crypto'
import { type FakeLogto, startFakeLogto } from '@coreloom-auth/adonis/testing'
import { test as base, expect, type Page } from '@playwright/test'
import { run, stop, untilReady } from './server'

export { expect }

type Person = { sub: string; name: string; email: string }

/** One Terminal and one stand-in for Coreloom Auth for each worker, and someone new for each test. */
export const test = base.extend<{ person: Person }, { logto: FakeLogto; terminalUrl: string }>({
  logto: [
    // biome-ignore lint/correctness/noEmptyPattern: Playwright reads what a fixture needs there.
    async ({}, use) => {
      const logto = await startFakeLogto()
      await use(logto)
      await logto.close()
    },
    { scope: 'worker' },
  ],
  terminalUrl: [
    async ({ logto }, use, worker) => {
      const PORT = String(44_100 + worker.parallelIndex)
      const url = `http://localhost:${PORT}`
      const server = run(['bin/server.js'], {
        PORT,
        APP_URL: url,
        OIDC_ISSUER: logto.issuer,
        OIDC_CLIENT_ID: logto.clientId,
        OIDC_CLIENT_SECRET: logto.clientSecret,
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
