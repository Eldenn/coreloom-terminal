import { column } from '@adonisjs/lucid/orm'
import { RepositorySchema } from '#database/schema'

export type Platform = 'github' | 'gitlab'

/** A repository that someone uses in their spaces, with the token that pushes to it. */
export default class Repository extends RepositorySchema {
  @column()
  declare platform: Platform

  /** Never in an answer, even by accident. */
  @column({ serializeAs: null })
  declare encryptedToken: string
}
