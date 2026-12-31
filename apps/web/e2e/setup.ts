import { once } from 'node:events'
import { cp, rm } from 'node:fs/promises'
import path from 'node:path'
import { API, run } from './server'

/** Puts the web app where the API serves it, as the Dockerfile does, and prepares the database. */
export default async function setup() {
  const pages = path.join(API, 'public')
  await rm(pages, { recursive: true, force: true })
  await cp(path.resolve(import.meta.dirname, '../dist'), pages, { recursive: true })

  const [code] = await once(run(['ace.js', 'migration:run', '--force', '--compact-output']), 'exit')
  if (code !== 0) throw new Error('The database could not be prepared: is `pnpm db:up` done?')
}
