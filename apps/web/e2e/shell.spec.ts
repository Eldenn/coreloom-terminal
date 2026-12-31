import { expectAccessible } from './accessible'
import { expect, signIn, test } from './terminal'

test('keeps the language and the theme people choose', async ({ page }) => {
  await signIn(page)
  const html = page.locator('html')
  await page.getByRole('button', { name: 'Language' }).click()
  await page.getByRole('menuitemradio', { name: 'Français' }).click()
  await expect(page.getByRole('heading', { name: 'Espaces', level: 1 })).toBeVisible()
  await expect(html).toHaveAttribute('lang', 'fr')

  const light = (await html.getAttribute('data-theme')) === 'light'
  await page.getByRole('button', { name: /^Thème/ }).click()
  await page.getByRole('menuitemradio', { name: light ? 'Sombre' : 'Clair' }).click()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Espaces', level: 1 })).toBeVisible()
  expect((await html.getAttribute('data-theme')) === 'light').toBe(!light)
  await expectAccessible(page)
})

test('says when nothing answers, and recovers', async ({ page }) => {
  await page.route('**/api/session', (route) => route.abort())
  await page.goto('/')
  await expect(
    page.getByRole('heading', { name: 'Coreloom Terminal does not answer' }),
  ).toBeVisible()
  await expectAccessible(page)
  await page.unroute('**/api/session')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
})

test('leads back from an unknown address', async ({ page }) => {
  await page.goto('/nowhere')
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
  await expectAccessible(page)
  await page.getByRole('link', { name: 'Back to the home page' }).click()
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
})
