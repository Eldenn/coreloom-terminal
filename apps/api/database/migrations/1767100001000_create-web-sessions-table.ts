import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * On the server, so that signing out of another Coreloom app can close them. Not `sessions`: in
 * Terminal, a session is a tool that runs in a space.
 */
export default class extends BaseSchema {
  protected tableName = 'web_sessions'

  override async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.string('id').primary()
      table.text('data').notNullable()
      // What @adonisjs/session calls a tag: here, the id of the person at Coreloom Auth.
      table.string('user_id').nullable().index()
      table.timestamp('expires_at').notNullable().index()
    })
  }

  override async down() {
    this.schema.dropTable(this.tableName)
  }
}
