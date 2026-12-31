import { Env } from '@adonisjs/core/env'

export default await Env.create(new URL('../', import.meta.url), {
  NODE_ENV: Env.schema.enum(['development', 'production', 'test'] as const),
  HOST: Env.schema.string({ format: 'host' }),
  PORT: Env.schema.number(),
  LOG_LEVEL: Env.schema.enum.optional([
    'fatal',
    'error',
    'warn',
    'info',
    'debug',
    'trace',
    'silent',
  ] as const),
  APP_KEY: Env.schema.string(),
  /** The PostgreSQL database, as postgres://user:password@host:port/name. */
  DB_URL: Env.schema.string(),
  /** Where people open Terminal. */
  APP_URL: Env.schema.string({ format: 'url', tld: false }),
  /** Where Coreloom Auth sends them back, when it is not there: in development, Vite is in front. */
  API_URL: Env.schema.string.optional({ format: 'url', tld: false }),
  /** What Coreloom Auth gives to each app. */
  OIDC_ISSUER: Env.schema.string({ format: 'url', tld: false }),
  OIDC_CLIENT_ID: Env.schema.string(),
  OIDC_CLIENT_SECRET: Env.schema.string(),
  /** Set in the image when it is released. */
  TERMINAL_VERSION: Env.schema.string.optional(),
})
