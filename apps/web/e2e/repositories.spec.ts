import type { Page } from '@playwright/test'
import { expectAccessible } from './accessible'
import { askElsewhere, expect, repositoryIds, signIn, test } from './terminal'

const dialog = (page: Page) => page.getByRole('dialog', { name: 'Add a repository' })

async function openAdd(page: Page): Promise<void> {
  await signIn(page)
  await page.goto('/repositories?new=true')
  await expect(dialog(page)).toBeVisible()
}

async function add(page: Page, address: string, token: string): Promise<void> {
  await dialog(page).getByLabel('Address').fill(address)
  await dialog(page).getByLabel('Token').fill(token)
  await dialog(page).getByRole('button', { name: 'Add the repository' }).click()
}

test('adds the first repository, and never gives its token back', async ({ page, git }) => {
  const problems: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text())
  })
  const address = git.add('team/tools/app', { branch: 'release/2.x' })
  const name = new URL(address).host + new URL(address).pathname
  await signIn(page)
  await page.goto('/repositories')
  await expect(page.getByRole('heading', { name: 'No repositories yet' })).toBeVisible()
  await expectAccessible(page)
  await page.getByRole('link', { name: 'Add a repository' }).click()
  await expect(page).toHaveURL(/\/repositories\?new=true$/)
  await expectAccessible(page)

  const answering = page.waitForResponse(
    (response) => response.request().method() === 'POST' && response.url().includes('repositories'),
  )
  await add(page, `${address}.git`, git.token)
  expect(await (await answering).text()).not.toContain(git.token)
  await expect(dialog(page)).toBeHidden()
  await expect(page).toHaveURL(/\/repositories$/)
  await expect(page.getByRole('link', { name: 'Add a repository' })).toBeFocused()
  const row = page.getByRole('listitem').filter({ hasText: name })
  await expect(row.getByRole('link', { name })).toHaveAttribute('href', address)
  await expect(row).toContainText('GitLab')
  await expect(row).toContainText('Main branch: release/2.x')
  await expect(row).toContainText(/Token checked on \w{3} \d+, \d{4}/)
  await expectAccessible(page)

  await page.reload()
  await expect(row).toBeVisible()
  expect(await page.content()).not.toContain(git.token)
  const kept = await page.evaluate(() =>
    JSON.stringify([{ ...localStorage }, { ...sessionStorage }]),
  )
  expect(kept).not.toContain(git.token)
  expect(problems).toEqual([])
})

test('says why a token is refused, and keeps the address', async ({ page, git }) => {
  const address = git.add('team/app', { branch: null })
  await openAdd(page)
  await add(page, address, 'glpat-wrong')
  await expect(page.getByRole('alert')).toContainText('The platform refused this token')
  await expect(page.getByRole('alert')).toBeInViewport({ ratio: 1 })
  await expect(dialog(page).getByRole('button', { name: 'Add the repository' })).toBeInViewport({
    ratio: 1,
  })
  await expect(dialog(page).getByLabel('Address')).toHaveValue(address)
  const token = dialog(page).getByLabel('Token')
  await expect(token).toHaveValue('glpat-wrong')
  await expect(token).toBeFocused()
  await expect(token).toHaveAttribute('type', 'password')
  await expectAccessible(page)

  await token.fill(git.token)
  await page.keyboard.press('Enter')
  await expect(dialog(page)).toBeHidden()
  await expect(page.getByText('No main branch: it is empty')).toBeVisible()
})

test('takes the same token again once it can push', async ({ page, git }) => {
  const address = git.add('team/app', { canPush: false })
  await openAdd(page)
  await add(page, address, git.token)
  await expect(page.getByRole('alert')).toContainText('This token cannot push to this repository')
  git.add('team/app')
  await dialog(page).getByRole('button', { name: 'Add the repository' }).click()
  await expect(dialog(page)).toBeHidden()
  await expect(page.getByText('Main branch: main')).toBeVisible()
})

test('says that it is checking, and when the platform does not answer', async ({ page, git }) => {
  const address = git.add('team/app')
  const asked = new Promise<() => void>((resolve) => {
    git.failure = {
      matches: /receive-pack/,
      answer: (response) => resolve(() => response.writeHead(500).end()),
    }
  })
  await openAdd(page)
  await add(page, address, git.token)
  await expect(dialog(page).getByRole('button', { name: 'Checking the token…' })).toBeDisabled()
  const fail = await asked
  fail()
  await expect(page.getByRole('alert')).toContainText('The platform did not answer')
})

test('refuses an address before asking anything', async ({ page, git }) => {
  await openAdd(page)
  let asked = 0
  page.on('request', (request) => {
    if (request.method() === 'POST') asked++
  })
  for (const address of ['github.com/ada/site', 'http://gitlab.example.com/team/app']) {
    await add(page, address, git.token)
    await expect(dialog(page).getByText('Write the whole address of a repository')).toBeVisible()
    await expect(dialog(page).getByLabel('Address')).toBeFocused()
  }
  await expect(dialog(page).getByRole('listitem')).toHaveCount(0)
  await expectAccessible(page)
  expect(asked).toBe(0)
  expect(git.requests).toEqual([])
})

test('explains how to prepare a repository, where it is', async ({ page }) => {
  await openAdd(page)
  const link = (name: string) => dialog(page).getByRole('link', { name })
  await dialog(page).getByLabel('Address').fill('https://github.com/ada/site.git')
  await expect(link('Create the token on GitHub')).toHaveAttribute(
    'href',
    'https://github.com/settings/personal-access-tokens/new?name=Coreloom+Terminal&target_name=ada&contents=write&pull_requests=write',
  )
  await expect(link('Create the token on GitHub')).toHaveAttribute('target', '_blank')
  await expect(link('Create the token on GitHub')).toHaveAttribute('rel', 'noreferrer')
  await expect(link('Protect the branch on GitHub')).toHaveAttribute(
    'href',
    'https://github.com/ada/site/settings/branches',
  )
  await expect(dialog(page).getByText('Only select repositories')).toBeVisible()
  await expectAccessible(page)

  await dialog(page).getByLabel('Address').fill('https://git.example.com/team/app')
  await expect(link('Create the token on GitLab')).toHaveAttribute(
    'href',
    'https://git.example.com/team/app/-/settings/access_tokens',
  )
  await expect(link('Create a personal token')).toHaveAttribute(
    'href',
    /^https:\/\/git\.example\.com\/-\/user_settings\/personal_access_tokens\?.*scopes=write_repository$/,
  )
  await expect(link('Protect the branch on GitLab')).toHaveAttribute(
    'href',
    'https://git.example.com/team/app/-/settings/repository',
  )
  await expectAccessible(page)
})

test('replaces a token, then deletes the repository', async ({ page, git }) => {
  const address = git.add('team/app')
  const { host } = new URL(address)
  await openAdd(page)
  await add(page, address, git.token)
  await expect(dialog(page)).toBeHidden()
  await page.getByRole('link', { name: 'Add a repository' }).click()
  await add(page, `${address}/`, git.token)
  await expect(page.getByRole('alert')).toContainText('This repository is already in your list')
  await expect(dialog(page).getByLabel('Address')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toBeHidden()

  git.repositories.clear()
  const replace = page.getByRole('button', { name: `Replace the token of ${host}/team/app` })
  await replace.click()
  const replacing = page.getByRole('dialog', { name: 'Replace the token' })
  await expect(replacing.getByLabel('Address')).toHaveCount(0)
  await replacing.getByLabel('Token').fill(git.token)
  await replacing.getByRole('button', { name: 'Replace the token' }).click()
  await expect(replacing.getByRole('alert')).toContainText('does not find this repository')
  await expectAccessible(page)
  git.token = 'glpat-new'
  git.add('team/app', { branch: 'trunk' })
  await replacing.getByLabel('Token').fill(git.token)
  await replacing.getByRole('button', { name: 'Replace the token' }).click()
  await expect(replacing).toBeHidden()
  await expect(page.getByText('Main branch: trunk')).toBeVisible()
  await expect(replace).toBeFocused()

  const deleting = page.getByRole('alertdialog', { name: `Delete ${host}/team/app?` })
  await page.getByRole('button', { name: `Delete ${host}/team/app` }).click()
  await expect(deleting).toContainText('Nothing changes on GitLab')
  await expectAccessible(page)
  await page.route('**/api/repositories/*', (route) => route.abort())
  await deleting.getByRole('button', { name: 'Delete' }).click()
  await expect(deleting.getByRole('alert')).toContainText('Coreloom Terminal did not answer')
  await page.unroute('**/api/repositories/*')
  await deleting.getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByRole('heading', { name: 'No repositories yet' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Add a repository' })).toBeFocused()
})

test('shows a repository that another tab added first', async ({ page, git }) => {
  const address = git.add('team/app')
  await openAdd(page)
  const body = { address, token: git.token }
  await askElsewhere(page, { method: 'POST', path: '/api/repositories', body })
  await add(page, address, git.token)
  await expect(page.getByRole('alert')).toContainText('This repository is already in your list')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('listitem').filter({ hasText: 'team/app' })).toBeVisible()
})

test('shows a repository that was saved without an answer', async ({ page, git }) => {
  const address = git.add('team/app')
  await openAdd(page)
  await page.route('**/api/repositories', async (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    await route.fetch()
    await route.abort()
  })
  await add(page, address, git.token)
  await expect(page.getByRole('alert')).toContainText('Coreloom Terminal did not answer')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('listitem').filter({ hasText: 'team/app' })).toBeVisible()
})

test('forgets a repository deleted in another tab, once people read why', async ({ page, git }) => {
  const address = git.add('team/app')
  await openAdd(page)
  await add(page, address, git.token)
  await expect(dialog(page)).toBeHidden()
  const [id] = await repositoryIds(page)
  await askElsewhere(page, { method: 'DELETE', path: `/api/repositories/${id}` })

  await page.getByRole('button', { name: /^Replace the token of/ }).click()
  const replacing = page.getByRole('dialog', { name: 'Replace the token' })
  await replacing.getByLabel('Token').fill(git.token)
  await replacing.getByRole('button', { name: 'Replace the token' }).click()
  await expect(replacing.getByRole('alert')).toContainText('no longer in your list')
  await expectAccessible(page)
  await expect(replacing.getByRole('alert')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('heading', { name: 'No repositories yet' })).toBeVisible()
  await expect(replacing).toBeHidden()
  await expect(page.getByRole('link', { name: 'Add a repository' })).toBeFocused()
})

test('reads the list again after a new token was saved without an answer', async ({
  page,
  git,
}) => {
  const address = git.add('team/app')
  await openAdd(page)
  await add(page, address, git.token)
  await expect(page.getByText('Main branch: main')).toBeVisible()
  git.add('team/app', { branch: 'trunk' })
  await page.route('**/api/repositories/*/token', async (route) => {
    await route.fetch()
    await route.abort()
  })
  const replace = page.getByRole('button', { name: /^Replace the token of/ })
  await replace.click()
  const replacing = page.getByRole('dialog', { name: 'Replace the token' })
  await replacing.getByLabel('Token').fill(git.token)
  await replacing.getByRole('button', { name: 'Replace the token' }).click()
  await expect(replacing.getByRole('alert')).toContainText('Coreloom Terminal did not answer')
  await page.keyboard.press('Escape')
  await expect(page.getByText('Main branch: trunk')).toBeVisible()
  await expect(replace).toBeFocused()
})

test('takes a deleted repository away, even when the list does not come', async ({ page, git }) => {
  const address = git.add('team/app')
  await openAdd(page)
  await add(page, address, git.token)
  await expect(dialog(page)).toBeHidden()
  await page.route('**/api/repositories', (route) => route.abort())
  await page.getByRole('button', { name: /^Delete/ }).click()
  const deleting = page.getByRole('alertdialog')
  await deleting.getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByRole('heading', { name: 'No repositories yet' })).toBeVisible()
  await expect(deleting).toBeHidden()
  await expect(page.getByRole('link', { name: 'Add a repository' })).toBeFocused()
})

test('adds a repository from the keyboard, in French', async ({ page, git }) => {
  const address = git.add('team/app')
  await signIn(page)
  await page.getByRole('button', { name: 'Language' }).click()
  await page.getByRole('menuitemradio', { name: 'Français' }).click()
  await page.goto('/repositories')
  const link = page.getByRole('link', { name: 'Ajouter un dépôt' })
  await expect(link).toBeVisible()
  await expectAccessible(page)
  while (!(await link.evaluate((element) => element === document.activeElement))) {
    await page.keyboard.press('Tab')
  }
  await page.keyboard.press('Enter')
  const french = page.getByRole('dialog', { name: 'Ajouter un dépôt' })
  await expect(french.getByLabel('Adresse')).toBeFocused()
  await page.keyboard.type(address)
  // Through the three links of the help.
  await expect(french.getByRole('link')).toHaveCount(3)
  for (let step = 0; step < 4; step++) await page.keyboard.press('Tab')
  await expect(french.getByLabel('Jeton')).toBeFocused()
  await page.keyboard.type('glpat-wrong')
  await page.keyboard.press('Enter')
  await expect(french.getByRole('alert')).toContainText('La plateforme a refusé ce jeton')
  await expectAccessible(page)
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type(git.token)
  await page.keyboard.press('Enter')
  await expect(french).toBeHidden()
  await expect(page.getByText('Branche principale : main')).toBeVisible()
  await expect(page.getByText(/^Jeton vérifié le \d+/)).toBeVisible()
  await expect(link).toBeFocused()
})

test('says when the list does not come, and recovers', async ({ page }) => {
  await signIn(page)
  await page.route('**/api/repositories', (route) => route.abort())
  await page.goto('/repositories')
  await expect(
    page.getByRole('heading', { name: 'Coreloom Terminal does not answer' }),
  ).toBeVisible()
  await expectAccessible(page)
  await page.unroute('**/api/repositories')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('heading', { name: 'No repositories yet' })).toBeVisible()
})
