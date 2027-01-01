import type { Page } from '@playwright/test'
import { expectAccessible } from './accessible'
import { FakeSpaces } from './spaces-stand-in'
import { expect, signIn, test } from './terminal'

const row = (page: Page, name: string) => page.getByRole('listitem').filter({ hasText: name })

test('creates a first space, on a repository added on the way', async ({ page, git }) => {
  const spaces = await new FakeSpaces().on(page)
  const address = git.add('ada/site', { branch: 'main' })
  await signIn(page)
  await expect(page.getByRole('heading', { name: 'No spaces yet' })).toBeVisible()
  await page.getByRole('link', { name: 'New space' }).click()
  await expect(page.getByRole('heading', { name: 'New space', level: 1 })).toBeVisible()

  await page.getByRole('button', { name: 'Create the space' }).click()
  await expect(page.getByText('Give a name of 1 to 100 characters.')).toBeVisible()
  await expect(page.getByLabel('Name')).toBeFocused()
  await page.getByLabel('Name').fill('Fix the menu')

  await page.getByRole('button', { name: 'Add a repository' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add a repository' })
  await dialog.getByLabel('Address').fill(address)
  await dialog.getByLabel('Token').fill(git.token)
  await dialog.getByRole('button', { name: 'Add the repository' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('checkbox', { name: /ada\/site/ })).toBeChecked()
  await expect(page.getByLabel('Name')).toHaveValue('Fix the menu')
  await expect(page.getByText('1 of 3')).toBeVisible()
  await expectAccessible(page)

  const asking = page.waitForRequest((request) => request.method() === 'POST')
  await page.getByRole('button', { name: 'Create the space' }).click()
  expect((await asking).postDataJSON()).toEqual({
    name: 'Fix the menu',
    repositoryIds: [expect.any(Number)],
  })
  await expect(page).toHaveURL(/\/spaces$/)
  const created = row(page, 'Fix the menu')
  await expect(created.getByRole('status')).toContainText('Preparing the image')
  await expect(created.getByRole('button', { name: 'Delete Fix the menu' })).toBeDisabled()

  const repository = { repositoryId: 1, address, folder: 'site', cloned: false }
  spaces.change(1, { step: 'clone', repositories: [repository] })
  await expect(created.getByRole('status')).toContainText('Cloning site')
  spaces.change(1, { state: 'running', step: null })
  await expect(created.getByRole('status')).toHaveText('Running')
  await expectAccessible(page)
})

test('pauses and resumes a space from the keyboard', async ({ page }) => {
  const spaces = await new FakeSpaces().on(page)
  spaces.add({ name: 'Menu' })
  await signIn(page)
  const status = row(page, 'Menu').getByRole('status')
  await expect(page.getByText('1 of 3 running')).toBeVisible()
  await page.getByRole('button', { name: 'Pause Menu' }).focus()
  await page.keyboard.press('Enter')
  await expect(status).toContainText('Its memory is being saved')
  // Asked twice, done once.
  await page.keyboard.press('Enter')
  spaces.change(1, { state: 'paused' })
  await expect(status).toHaveText('Paused')
  await expect(page.getByText('0 of 3 running')).toBeVisible()
  const resume = page.getByRole('button', { name: 'Resume Menu' })
  await expect(resume).toBeFocused()

  spaces.refusal = { status: 409, code: 'spaces_limit', details: { limit: 3 } }
  await page.keyboard.press('Enter')
  await expect(page.getByRole('alert')).toContainText('Pause one, then try again')
  await page.keyboard.press('Enter')
  await expect(status).toHaveText('Resuming')
  await expect(page.getByRole('alert')).toBeHidden()
  spaces.change(1, { state: 'running' })
  await expect(status).toHaveText('Running')
  expect(spaces.asked).toEqual([
    'POST /api/spaces/1/pause',
    'POST /api/spaces/1/resume',
    'POST /api/spaces/1/resume',
  ])
})

test('says what deleting a space would lose, before it does', async ({ page }) => {
  const spaces = await new FakeSpaces().on(page)
  spaces.add({ name: 'Menu' })
  await signIn(page)
  await page.getByRole('button', { name: 'Delete Menu' }).click()
  const dialog = page.getByRole('alertdialog', { name: 'Delete Menu?' })
  spaces.refusal = {
    status: 409,
    code: 'space_unpushed',
    details: {
      repositories: [{ folder: 'site', changes: 2, commits: 1, stashes: 0 }],
      others: ['notes.md'],
    },
  }
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('site — 2 changed files and 1 commit')
  await expect(dialog.getByRole('alert')).toContainText('Outside the repositories — notes.md')
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused()
  await expectAccessible(page)

  // Opened again, it checks again.
  await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden()
  await page.getByRole('button', { name: 'Delete Menu' }).click()
  await expect(dialog.getByRole('button', { name: 'Delete anyway' })).toBeHidden()
  spaces.refusal = { status: 409, code: 'space_unchecked' }
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('could not check')
  await dialog.getByRole('button', { name: 'Delete anyway' }).click()
  await expect(page.getByRole('heading', { name: 'No spaces yet' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'New space' })).toBeFocused()
  expect(spaces.asked).toEqual([
    'DELETE /api/spaces/1',
    'DELETE /api/spaces/1',
    'DELETE /api/spaces/1?discard=true',
  ])
})

test('says what to do about a space that failed', async ({ page }) => {
  const spaces = await new FakeSpaces().on(page)
  spaces.add({ name: 'Menu', state: 'failed', failure: 'token_refused' })
  spaces.add({ name: 'Search', state: 'lost' })
  await signIn(page)
  await expect(row(page, 'Menu').getByRole('status')).toContainText('Replace it in Repositories')
  await expect(row(page, 'Search').getByRole('status')).toContainText('no longer has this space')
  await expect(page.getByRole('button', { name: /^(Pause|Resume)/ })).toHaveCount(0)
  await expectAccessible(page)
})

test('says when Terminal has no E2B, and keeps what was typed', async ({ page }) => {
  // The API itself: these tests give it no key.
  await signIn(page)
  await page.goto('/spaces/new')
  await page.getByLabel('Name').fill('Fix the menu')
  await page.getByRole('button', { name: 'Create the space' }).click()
  await expect(page.getByRole('alert')).toContainText('Set E2B_API_KEY')
  await expect(page.getByLabel('Name')).toHaveValue('Fix the menu')
})
