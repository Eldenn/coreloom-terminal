import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'space_repositories'

  override async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id').notNullable()
      table.integer('space_id').notNullable().references('spaces.id').onDelete('CASCADE')
      // The space keeps its copy when the repository leaves Terminal.
      table
        .integer('repository_id')
        .nullable()
        .references('repositories.id')
        .onDelete('SET NULL')
        .index()
      table.string('address', 500).notNullable()
      table.string('folder').notNullable()
      table.boolean('cloned').notNullable().defaultTo(false)
      // Also finds the repositories of a space.
      table.unique(['space_id', 'folder'])
    })
  }

  override async down() {
    this.schema.dropTable(this.tableName)
  }
}
