import type { HttpContext } from '@adonisjs/core/http'
import { serializeSpace } from '#app/spaces/serializers/space-serializer'
import {
  createSpace,
  findSpace,
  listSpaces,
  pauseSpace,
  readRoom,
  removeSpace,
  resumeSpace,
} from '#app/spaces/services/spaces'
import { createSpaceInput, removeSpaceInput } from '#app/spaces/validators/spaces-input'

export default class SpacesController {
  async index({ auth, response }: HttpContext) {
    const [spaces, room] = await Promise.all([listSpaces(auth.getUserOrFail()), readRoom()])
    return response.ok({ spaces: spaces.map(serializeSpace), room })
  }

  async show({ auth, params, response }: HttpContext) {
    return response.ok({ space: serializeSpace(await findSpace(auth.getUserOrFail(), params.id)) })
  }

  async store({ auth, containerResolver, request, response }: HttpContext) {
    const input = await request.validateUsing(createSpaceInput)
    const place = await containerResolver.make('spaces.place')
    const space = await createSpace(place, auth.getUserOrFail(), input)
    response.header('Location', `/api/spaces/${space.id}`)
    return response.accepted({ space: serializeSpace(space) })
  }

  async pause({ auth, containerResolver, params, response }: HttpContext) {
    const place = await containerResolver.make('spaces.place')
    const space = await pauseSpace(place, auth.getUserOrFail(), params.id)
    return response.accepted({ space: serializeSpace(space) })
  }

  async resume({ auth, containerResolver, params, response }: HttpContext) {
    const place = await containerResolver.make('spaces.place')
    const space = await resumeSpace(place, auth.getUserOrFail(), params.id)
    return response.accepted({ space: serializeSpace(space) })
  }

  async destroy({ auth, containerResolver, params, request, response }: HttpContext) {
    const input = await removeSpaceInput.validate(request.qs())
    const place = await containerResolver.make('spaces.place')
    await removeSpace(place, auth.getUserOrFail(), params.id, input)
    return response.noContent()
  }
}
