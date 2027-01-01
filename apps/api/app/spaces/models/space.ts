import { column, hasMany } from '@adonisjs/lucid/orm'
import type { HasMany } from '@adonisjs/lucid/types/relations'
import Session from '#app/spaces/models/session'
import SpaceRepository from '#app/spaces/models/space-repository'
import { SpaceSchema } from '#database/schema'

/** `lost`: E2B no longer has it. `failed`: it was never made. */
export type SpaceState =
  | 'creating'
  | 'running'
  | 'pausing'
  | 'paused'
  | 'resuming'
  | 'deleting'
  | 'failed'
  | 'lost'

export type SpaceStep = 'image' | 'start' | 'clone'

export type SpaceFailure =
  | 'e2b_unreachable'
  | 'e2b_key_refused'
  | 'no_memory'
  | 'token_refused'
  | 'clone_failed'
  | 'interrupted'
  | 'unexpected'

export default class Space extends SpaceSchema {
  @column()
  declare state: SpaceState

  @column()
  declare step: SpaceStep | null

  @column()
  declare failure: SpaceFailure | null

  @hasMany(() => SpaceRepository)
  declare repositories: HasMany<typeof SpaceRepository>

  @hasMany(() => Session)
  declare sessions: HasMany<typeof Session>
}
