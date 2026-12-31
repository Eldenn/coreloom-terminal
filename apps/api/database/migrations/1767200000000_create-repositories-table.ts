import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'repositories'

  override async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id').notNullable()
      table.integer('user_id').notNullable().references('users.id').onDelete('CASCADE')
      table.enum('platform', ['github', 'gitlab']).notNullable()
      table.string('address', 500).notNullable()
      // Null when the repository has none, such as an empty one.
      table.string('main_branch').nullable()
      table.text('encrypted_token').notNullable()
      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').notNullable()
      // Also finds the repositories of someone.
      table.unique(['user_id', 'address'])
    })
  }

  override async down() {
    this.schema.dropTable(this.tableName)
  }
}
