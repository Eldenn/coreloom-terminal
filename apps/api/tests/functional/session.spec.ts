import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'
import User from '#app/users/models/user'
import env from '#start/env'
import { Browser } from '#tests/browser'
import { logto } from '#tests/logto'

const HOME = env.get('APP_URL')
const ADA = { sub: 'ada', email: 'ada@coreloom.test', email_verified: true, name: 'Ada' }

test.group('Session', (group) => {
  group.each.setup(() => {
    logto.person = ADA
    return testUtils.db().truncate()
  })

  test('knows nobody before a sign-in', async ({ assert }) => {
    assert.isNull(await new Browser().user())
  })

  test('is never kept by a cache', async ({ assert }) => {
    const response = await new Browser().open('/api/session')
    assert.equal(response.headers.get('cache-control'), 'private, no-store')
  })

  test('opens for someone new, on the page they wanted', async ({ assert }) => {
    const browser = new Browser()
    assert.equal(await browser.signIn('/spaces?new=true'), `${HOME}/spaces?new=true`)
    assert.containSubset(await browser.user(), { name: 'Ada', email: 'ada@coreloom.test' })
    assert.isNull(await new Browser().user())
  })

  test('finds the same account again, with a new name and email', async ({ assert }) => {
    await new Browser().signIn()
    const before = await User.findByOrFail('logtoId', 'ada')
    logto.person = { ...ADA, name: 'Ada Lovelace', email: 'lovelace@coreloom.test' }
    const browser = new Browser()
    await browser.signIn()
    assert.deepEqual(await browser.user(), {
      id: before.id,
      name: 'Ada Lovelace',
      email: 'lovelace@coreloom.test',
    })
  })

  test('never mixes two people who had the same email', async ({ assert }) => {
    await new Browser().signIn()
    logto.person = { ...ADA, sub: 'grace', name: 'Grace' }
    const browser = new Browser()
    await browser.signIn()
    assert.containSubset(await browser.user(), { name: 'Grace' })
    assert.lengthOf(await User.all(), 2)
  })

  test('makes one account for two first visits at once', async ({ assert }) => {
    const landings = await Promise.all([new Browser().signIn(), new Browser().signIn()])
    assert.deepEqual(landings, [`${HOME}/`, `${HOME}/`])
    assert.lengthOf(await User.all(), 1)
  })

  test('says why nobody signed in', async ({ assert }) => {
    logto.person = null
    const browser = new Browser()
    assert.equal(await browser.signIn('/spaces'), `${HOME}/spaces?auth_error=cancelled`)
    assert.isNull(await browser.user())
  })

  test('closes from Terminal, and says where to sign out of the rest', async ({ assert }) => {
    const browser = new Browser()
    await browser.signIn()
    const response = await browser.open('/auth/logout', {
      method: 'POST',
      headers: { origin: HOME },
    })
    assert.include(await response.text(), `${logto.issuer}/session/end`)
    assert.isNull(await browser.user())
  })

  test('stays open when the page of another app asks to close it', async ({ assert }) => {
    const browser = new Browser()
    await browser.signIn()
    for (const origin of ['http://notes.coreloom.localhost', 'null']) {
      const response = await browser.open('/auth/logout', { method: 'POST', headers: { origin } })
      assert.equal(response.status, 403)
    }
    assert.isNotNull(await browser.user())
  })

  test('closes when the person signs out of another app', async ({ assert }) => {
    const [ada, grace] = [new Browser(), new Browser()]
    await ada.signIn()
    logto.person = { sub: 'grace', name: 'Grace' }
    await grace.signIn()
    const response = await fetch(`${HOME}/auth/backchannel-logout`, {
      method: 'POST',
      body: new URLSearchParams({ logout_token: await logto.logoutToken('ada') }),
    })
    assert.equal(response.status, 204)
    assert.isNull(await ada.user())
    assert.isNotNull(await grace.user())
  })
})
