import { Application } from '@adonisjs/core/app'
import app from '@adonisjs/core/services/app'
import logger from '@adonisjs/core/services/logger'
import type { ApplicationService } from '@adonisjs/core/types'
import { test } from '@japa/runner'
import env from '#start/env'
import { FakePlace } from '#tests/place-stand-in'
import SpacesProvider from '../../providers/spaces_provider.js'

/** The warnings of Terminal when it starts with these settings. */
async function warningsOf(settings: { E2B_API_URL: string; E2B_SANDBOX_URL: string }) {
  const warnings: string[] = []
  const { warn } = logger
  logger.warn = (...said: unknown[]) => {
    warnings.push(said.join(' '))
  }
  env.set('E2B_API_KEY', 'key')
  env.set('E2B_API_URL', settings.E2B_API_URL)
  env.set('E2B_SANDBOX_URL', settings.E2B_SANDBOX_URL)
  const place = await FakePlace.start()
  const web: ApplicationService = new Application(app.appRoot, {
    environment: 'web',
    importer: (path) => import(path),
  })
  await web.init()
  web.container.bindValue('logger', logger)
  web.container.bindValue('spaces.place', place)
  const provider = new SpacesProvider(web)
  try {
    await provider.ready()
  } finally {
    logger.warn = warn
    await provider.shutdown()
    await place.close()
    for (const name of ['E2B_API_KEY', 'E2B_API_URL', 'E2B_SANDBOX_URL'] as const) env.set(name, '')
  }
  return warnings
}

test.group('The start of the spaces', () => {
  test('says when they run on the public cloud of E2B', async ({ assert }) => {
    const local = { E2B_API_URL: 'http://localhost:3000', E2B_SANDBOX_URL: 'http://localhost:3002' }
    assert.deepEqual(await warningsOf(local), [])
    for (const missing of ['E2B_API_URL', 'E2B_SANDBOX_URL']) {
      const warnings = await warningsOf({ ...local, [missing]: '' })
      assert.lengthOf(warnings, 1)
      assert.match(warnings[0] ?? '', /public cloud of E2B.*E2B_API_URL.*E2B_SANDBOX_URL/)
    }
  })
})
