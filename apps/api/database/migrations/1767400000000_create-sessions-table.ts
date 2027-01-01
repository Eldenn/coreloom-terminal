import { BaseSchema } from '@adonisjs/lucid/schema'

/** A tool that runs in a space, in a terminal of its own. Not who is signed in: see `web_sessions`. */
export default class extends BaseSchema {
  protected tableName = 'sessions'

  override async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id').notNullable()
      table.integer('space_id').notNullable().references('spaces.id').onDelete('CASCADE').index()
      table.enum('tool', ['claude_code', 'shell']).notNullable()
      table.timestamp('created_at').notNullable()
    })
    // One agent per space, and as many shells as needed.
    this.schema.raw(
      "CREATE UNIQUE INDEX sessions_agent_unique ON sessions (space_id) WHERE tool <> 'shell'",
    )
    // The spaces that exist have their agent already.
    this.schema.raw(
      "INSERT INTO sessions (space_id, tool, created_at) SELECT id, 'claude_code', created_at FROM spaces",
    )
  }

  override async down() {
    this.schema.dropTable(this.tableName)
  }
}
