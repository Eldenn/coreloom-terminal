import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'

const screen = (page: Page) => page.getByRole('main').locator('.xterm-accessibility')

async function open(page: Page, name: string) {
  await page.goto('/')
  await page.getByLabel('New space').fill(name)
  await page.getByRole('button', { name: 'Create' }).click()
  await expect(screen(page)).toContainText('welcome')
}
async function type(page: Page, text: string) {
  await page.keyboard.type(text)
  await page.keyboard.press('Enter')
}

test.afterEach(async ({ page }) => {
  await page.goto('about:blank')
  await page.goto('/')
  page.on('dialog', (dialog) => dialog.accept())
  const removes = page.getByRole('button', { name: /^Delete/ })
  await page.waitForLoadState('networkidle')
  for (let left = await removes.count(); left > 0; left -= 1) {
    await removes.first().click()
    await expect(removes).toHaveCount(left - 1)
  }
})

test('a terminal is found again as it was left', async ({ page }) => {
  await open(page, 'Crew')
  await type(page, 'KEPT=$((40 + 2)); echo "kept $KEPT"')
  await expect(screen(page)).toContainText('kept 42')

  await page.reload()
  await expect(screen(page)).toContainText('kept 42')
  await type(page, 'echo "again $KEPT"')
  await expect(screen(page)).toContainText('again 42')
})

test('a paused space wakes up when it is opened', async ({ page }) => {
  await open(page, 'Crew')
  await type(page, 'echo $((40 + 2))')
  await expect(screen(page)).toContainText('42')
  await page.getByRole('button', { name: 'Pause Crew' }).click()
  await expect(screen(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'Crew (paused)', exact: true }).click()
  await expect(screen(page)).toContainText('42')
  await expect(page.getByRole('button', { name: 'Crew', exact: true })).toBeVisible()
})

test('removing a space asks first', async ({ page }) => {
  await open(page, 'Crew')
  page.once('dialog', (dialog) => dialog.dismiss())
  await page.getByRole('button', { name: 'Delete Crew' }).click()
  await expect(page.getByRole('button', { name: 'Crew', exact: true })).toBeVisible()
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Delete Crew' }).click()
  await expect(page.getByRole('button', { name: 'Crew', exact: true })).toHaveCount(0)
})

test('has no accessibility problem', async ({ page }) => {
  await open(page, 'Crew')
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations).toEqual([])
})

test.describe('in French', () => {
  test.use({ locale: 'fr-FR' })
  test('the page follows the browser', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByLabel('Nouvel espace')).toBeVisible()
    await expect(page.getByRole('status')).toHaveText('Choisissez un espace, ou créez-en un.')
  })
})
