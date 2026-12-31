import { mkdir, rm, writeFile } from 'node:fs/promises'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import type { PostgreConfig } from '@adonisjs/lucid/types/database'
import { test } from '@japa/runner'

test.group('Server', (group) => {
  // The image puts the web app there: a stand-in is enough to test how it is served.
  group.setup(async () => {
    await mkdir(app.publicPath('assets'), { recursive: true })
    await writeFile(app.publicPath('index.html'), '<title>Web app</title>')
    await writeFile(app.publicPath('assets/app-1a2b.js'), '')
    return () => rm(app.publicPath(), { recursive: true })
  })

  test('says that it is up, and in which version', async ({ client }) => {
    const response = await client.get('/api/health')
    response.assertStatus(200)
    response.assertBody({ status: 'ok', version: 'development' })
  })

  test('says when its database does not answer', async ({ client }) => {
    // Lucid opens the connection again by itself at the next query.
    const connection = app.config.get<PostgreConfig>('database.connections.pg')
    await db.manager.close(db.primaryConnectionName)
    db.manager.patch(db.primaryConnectionName, {
      ...connection,
      connection: {
        ...Object(connection.connection),
        connectionString: 'postgres://terminal:terminal@127.0.0.1:1/terminal',
      },
    })
    try {
      const response = await client.get('/api/health')
      response.assertStatus(503)
      response.assertBody({ status: 'database-down', version: 'development' })
    } finally {
      db.manager.patch(db.primaryConnectionName, connection)
    }
  })

  test('leaves every screen to the web app, protected', async ({ client }) => {
    for (const path of ['/', '/spaces/7']) {
      const response = await client.get(path)
      response.assertStatus(200)
      response.assertTextIncludes('Web app')
      response.assertHeader('cache-control', 'no-cache')
      response.assertHeader('x-content-type-options', 'nosniff')
      response.assertHeader('referrer-policy', 'no-referrer')
    }
  })

  test('lets browsers keep the files whose name follows their content', async ({ client }) => {
    const response = await client.get('/assets/app-1a2b.js')
    response.assertHeader('cache-control', 'public, max-age=31536000, immutable')
  })

  test('answers an unknown API address with an error, not a page', async ({ client }) => {
    for (const path of ['/api/unknown', '/auth/unknown']) {
      const response = await client.get(path).accept('json')
      response.assertStatus(404)
      response.assertBody({ message: 'Not found' })
    }
  })
})
