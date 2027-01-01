import type { Page, Request } from '@playwright/test'
import { expectAccessible } from './accessible'
import { FakeSpaces } from './spaces-stand-in'
import { askElsewhere, expect, repositoryIds, signIn, test } from './terminal'

const row = (page: Page, name: string) => page.getByRole('listitem').filter({ hasText: name })

/** What the page asks to create, once people press the button. */
async function create(page: Page): Promise<unknown> {
  const isCreation = (request: Request) =>
    request.method() === 'POST' && request.url().endsWith('/api/spaces')
  const asking = page.waitForRequest(isCreation)
  await page.getByRole('button', { name: 'Create the space' }).click()
  return (await asking).postDataJSON()
}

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
  // Held until the list is read again.
  await expect(resume).toHaveAttribute('aria-disabled', 'false')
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
      ignored: ['app/.env.local'],
    },
  }
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('site — 2 changed files and 1 commit')
  await expect(dialog.getByRole('alert')).toContainText('Outside the repositories — notes.md')
  await expect(dialog.getByRole('alert')).toContainText('Ignored by Git — app/.env.local')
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

test('says that only ignored files would be lost', async ({ page }) => {
  const spaces = await new FakeSpaces().on(page)
  spaces.add({ name: 'Menu' })
  await signIn(page)
  await page.getByRole('button', { name: 'Delete Menu' }).click()
  const dialog = page.getByRole('alertdialog', { name: 'Delete Menu?' })
  const details = { repositories: [], others: [], ignored: ['app/.env.local', 'app/dev.db'] }
  spaces.refusal = { status: 409, code: 'space_unpushed', details }
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(dialog.getByRole('alert').getByRole('listitem')).toHaveText([
    'Ignored by Git — app/.env.local, app/dev.db',
  ])
  await expectAccessible(page)
})

test('does not close while it deletes a space', async ({ page }) => {
  const spaces = await new FakeSpaces().on(page)
  spaces.add({ name: 'Menu' })
  await signIn(page)
  await page.getByRole('button', { name: 'Delete Menu' }).click()
  const dialog = page.getByRole('alertdialog', { name: 'Delete Menu?' })
  const cancel = dialog.getByRole('button', { name: 'Cancel' })
  const expectHeld = async () => {
    await page.keyboard.press('Escape')
    await expect(cancel).toHaveAttribute('aria-disabled', 'true')
    await cancel.focus()
    await page.keyboard.press('Enter')
    await expect(cancel).toBeFocused()
    await expectAccessible(page)
    await expect(dialog).toBeVisible()
  }

  let answer = spaces.hold()
  const details = { repositories: [], others: ['notes.md'] }
  spaces.refusal = { status: 409, code: 'space_unpushed', details }
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(dialog.getByRole('button', { name: 'Checking…' })).toBeVisible()
  await expectHeld()
  answer()
  await expect(dialog.getByRole('alert')).toContainText('notes.md')
  await expect(cancel).toHaveAttribute('aria-disabled', 'false')

  answer = spaces.hold()
  await dialog.getByRole('button', { name: 'Delete anyway' }).click()
  await expect(dialog.getByRole('button', { name: 'Deleting…' })).toBeVisible()
  await expect(dialog.getByRole('alert')).toContainText('notes.md')
  await expectHeld()
  answer()
  await expect(page.getByRole('heading', { name: 'No spaces yet' })).toBeVisible()
  expect(spaces.asked).toEqual(['DELETE /api/spaces/1', 'DELETE /api/spaces/1?discard=true'])
})

test('takes a deleted space away, even when the list does not come', async ({ page }) => {
  const spaces = await new FakeSpaces().on(page)
  spaces.add({ name: 'Menu' })
  await signIn(page)
  await page.getByRole('button', { name: 'Delete Menu' }).click()
  await page.route('**/api/spaces', (route) => route.abort())
  const dialog = page.getByRole('alertdialog', { name: 'Delete Menu?' })
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'No spaces yet' })).toBeVisible()
  await expect(dialog).toBeHidden()
  expect(spaces.asked).toEqual(['DELETE /api/spaces/1'])
})

test('creates a space without a repository deleted in another tab', async ({ page, git }) => {
  const spaces = await new FakeSpaces().on(page)
  await signIn(page)
  for (const name of ['ada/menu', 'ada/site']) {
    const body = { address: git.add(name), token: git.token }
    await askElsewhere(page, { method: 'POST', path: '/api/repositories', body })
  }
  const [menu, site] = await repositoryIds(page)
  await page.goto('/spaces/new')
  await page.getByLabel('Name').fill('Fix the menu')
  await page.getByRole('checkbox', { name: /ada\/menu/ }).check()
  await page.getByRole('checkbox', { name: /ada\/site/ }).check()
  await expect(page.getByText('1 of 3')).toBeVisible()
  await askElsewhere(page, { method: 'DELETE', path: `/api/repositories/${site}` })
  spaces.add({ name: 'From another tab' })

  spaces.refusal = { status: 404, code: 'not_found' }
  expect(await create(page)).toEqual({ name: 'Fix the menu', repositoryIds: [menu, site] })
  await expect(page.getByRole('alert')).toContainText('repository you chose was deleted')
  await expect(page.getByRole('checkbox')).toHaveCount(1)
  await expect(page.getByText('2 of 3')).toBeVisible()
  await expectAccessible(page)

  expect(await create(page)).toEqual({ name: 'Fix the menu', repositoryIds: [menu] })
  await expect(page).toHaveURL(/\/spaces$/)
})

test('keeps a repository added on the way, even when the list does not come', async ({
  page,
  git,
}) => {
  await new FakeSpaces().on(page)
  const address = git.add('ada/site')
  await signIn(page)
  await page.goto('/spaces/new')
  await page.getByLabel('Name').fill('Fix the menu')
  await page.route('**/api/repositories', (route) =>
    route.request().method() === 'GET' ? route.abort() : route.fallback(),
  )
  await page.getByRole('button', { name: 'Add a repository' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add a repository' })
  await dialog.getByLabel('Address').fill(address)
  await dialog.getByLabel('Token').fill(git.token)
  await dialog.getByRole('button', { name: 'Add the repository' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('checkbox', { name: /ada\/site/ })).toBeChecked()
  expect(await create(page)).toEqual({
    name: 'Fix the menu',
    repositoryIds: [expect.any(Number)],
  })
})

test('takes 10 repositories at most', async ({ page, git }) => {
  await new FakeSpaces().on(page)
  await signIn(page)
  for (let index = 0; index < 11; index++) {
    const body = { address: git.add(`ada/site-${index}`), token: git.token }
    await askElsewhere(page, { method: 'POST', path: '/api/repositories', body })
  }
  await page.goto('/spaces/new')
  await page.getByLabel('Name').fill('Fix the menu')
  const group = page.getByRole('group', { name: 'Repositories' })
  const choices = group.getByRole('checkbox')
  await expect(choices).toHaveCount(11)
  for (const choice of await choices.all()) await choice.check()
  await expect(group).toHaveAccessibleDescription('Choose 10 repositories at most.')
  await expect(group.getByText('Choose 10 repositories at most.')).toBeVisible()
  await expectAccessible(page)
  await page.getByRole('button', { name: 'Create the space' }).click()
  await expect(choices.first()).toBeFocused()
  await choices.first().uncheck()
  await expect(group).toHaveAccessibleDescription('')
  await choices.first().check()
  await expect(group).toHaveAccessibleDescription('Choose 10 repositories at most.')
})

test('counts only the repositories still there', async ({ page, git }) => {
  await new FakeSpaces().on(page)
  await signIn(page)
  for (let index = 0; index < 11; index++) {
    const body = { address: git.add(`ada/site-${index}`), token: git.token }
    await askElsewhere(page, { method: 'POST', path: '/api/repositories', body })
  }
  const [gone, ...left] = await repositoryIds(page)
  await page.goto('/spaces/new')
  await page.getByLabel('Name').fill('Fix the menu')
  const choices = page.getByRole('checkbox')
  await expect(choices).toHaveCount(11)
  for (const choice of await choices.all()) await choice.check()
  await expect(page.getByText('Choose 10 repositories at most.')).toBeVisible()
  await askElsewhere(page, { method: 'DELETE', path: `/api/repositories/${gone}` })
  // Any reading of the list will do: here, the one that follows an addition.
  await page.getByRole('button', { name: 'Add another repository' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add a repository' })
  await dialog.getByLabel('Address').fill(git.add('ada/site-1'))
  await dialog.getByLabel('Token').fill(git.token)
  await dialog.getByRole('button', { name: 'Add the repository' }).click()
  await expect(dialog.getByRole('alert')).toContainText('already in your list')
  await page.keyboard.press('Escape')
  await expect(choices).toHaveCount(10)
  expect(await create(page)).toEqual({ name: 'Fix the menu', repositoryIds: left })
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
