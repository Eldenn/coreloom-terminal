import type { HttpContext } from '@adonisjs/core/http'
import db from '@adonisjs/lucid/services/db'
import env from '#start/env'

export default class HealthController {
  async handle({ logger, response }: HttpContext) {
    const version = env.get('TERMINAL_VERSION', 'development')
    response.header('Cache-Control', 'no-store')
    try {
      await db.rawQuery('SELECT 1')
    } catch (error) {
      logger.error({ err: error }, 'The database does not answer')
      return response.serviceUnavailable({ status: 'database-down' as const, version })
    }
    return response.ok({ status: 'ok' as const, version })
  }
}
