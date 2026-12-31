import type { HttpContext } from '@adonisjs/core/http'
import { serializeRepository } from '#app/repositories/serializers/repository-serializer'
import {
  addRepository,
  deleteRepository,
  listRepositories,
  replaceToken,
} from '#app/repositories/services/repositories'
import {
  addRepositoryInput,
  replaceTokenInput,
} from '#app/repositories/validators/repositories-input'

export default class RepositoriesController {
  async index({ auth, response }: HttpContext) {
    const repositories = await listRepositories(auth.getUserOrFail())
    return response.ok({ repositories: repositories.map(serializeRepository) })
  }

  async store({ auth, request, response }: HttpContext) {
    const input = await request.validateUsing(addRepositoryInput)
    const repository = await addRepository(auth.getUserOrFail(), input)
    return response.created({ repository: serializeRepository(repository) })
  }

  async token({ auth, params, request, response }: HttpContext) {
    const { token } = await request.validateUsing(replaceTokenInput)
    const repository = await replaceToken(auth.getUserOrFail(), params.id, token)
    return response.ok({ repository: serializeRepository(repository) })
  }

  async destroy({ auth, params, response }: HttpContext) {
    await deleteRepository(auth.getUserOrFail(), params.id)
    return response.noContent()
  }
}
