import app from '@adonisjs/core/services/app'
import { defineConfig } from '@adonisjs/lucid'
import env from '#start/env'

// An option of `pg` that the types of Lucid do not know. Without it, a database that says nothing
// holds each request for a minute.
const connection = { connectionString: env.get('DB_URL'), connectionTimeoutMillis: 2000 }

export default defineConfig({
  connection: 'pg',
  connections: {
    pg: {
      client: 'pg',
      connection,
      migrations: { naturalSort: true, paths: ['database/migrations'] },
      // It rewrites database/schema.ts, which an installed Terminal does not have.
      schemaGeneration: { enabled: app.inDev },
    },
  },
})
