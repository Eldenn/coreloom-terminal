import { expectAccessible } from './accessible'
import { expect, signIn, test } from './terminal'

const SCREENS = ['Repositories', 'Settings', 'Spaces']

test('goes to every screen from the menu', async ({ page, isMobile }) => {
  await signIn(page)
  for (const name of SCREENS) {
    if (isMobile) await page.getByRole('button', { name: 'Toggle sidebar' }).click()
    await page.getByRole('link', { name, exact: true }).first().click()
    await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible()
    await expect(page).toHaveTitle(`${name} · Coreloom Terminal`)
    if (isMobile) await expect(page.getByRole('dialog')).toBeHidden()
    await expectAccessible(page)
  }
})

test('goes to every screen from the keyboard', async ({ page }) => {
  await signIn(page)
  const palette = page.getByRole('dialog', { name: 'Search or jump to…' })
  for (const name of SCREENS) {
    await page.keyboard.press('ControlOrMeta+k')
    await expect(palette).toBeVisible()
    await page.keyboard.type(name)
    await expect(palette.getByRole('option').first()).toHaveText(name)
    await page.keyboard.press('Enter')
    await expect(palette).toBeHidden()
    await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible()
  }
})
