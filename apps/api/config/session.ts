import { defineConfig, stores } from '@adonisjs/session'
import env from '#start/env'

export default defineConfig({
  enabled: true,
  cookieName: 'coreloom-terminal-session',
  clearWithBrowser: false,
  // After that long without a visit. Coreloom Auth remembers people longer: one click is enough.
  age: '12h',
  cookie: {
    path: '/',
    httpOnly: true,
    // On a PC, the Hub serves its apps over plain HTTP.
    secure: env.get('APP_URL').startsWith('https:'),
    // Not `strict`: people come back from Coreloom Auth with it.
    sameSite: 'lax',
  },
  store: 'database',
  stores: { database: stores.database({ tableName: 'web_sessions' }) },
})
