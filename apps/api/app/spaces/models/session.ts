import { column } from '@adonisjs/lucid/orm'
import { SessionSchema } from '#database/schema'

export type Tool = 'claude_code' | 'shell'

/** A tool that runs in a space, in a terminal of its own. */
export default class Session extends SessionSchema {
  @column()
  declare tool: Tool
}
