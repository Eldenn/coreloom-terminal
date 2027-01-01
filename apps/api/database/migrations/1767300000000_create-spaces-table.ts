import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'spaces'

  override async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id').notNullable()
      table.integer('user_id').notNullable().references('users.id').onDelete('CASCADE').index()
      table.string('name', 100).notNullable()
      table.string('branch').notNullable()
      table
        .enum('state', [
          'creating',
          'running',
          'pausing',
          'paused',
          'resuming',
          'deleting',
          'failed',
          'lost',
        ])
        .notNullable()
      // What a creation is at.
      table.enum('step', ['image', 'start', 'clone']).nullable()
      // Why the last action did not work.
      table.string('failure').nullable()
      // Its id where it runs. Null before it starts, or when it never did.
      table.string('place_id').nullable().unique()
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').notNullable()
    })
  }

  override async down() {
    this.schema.dropTable(this.tableName)
  }
}
