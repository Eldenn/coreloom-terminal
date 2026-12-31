import vine from '@vinejs/vine'

const MAX_REPOSITORIES = 10
/** What fits in an integer of PostgreSQL. */
const MAX_ID = 2 ** 31 - 1

export const createSpaceInput = vine.create({
  name: vine.string().trim().minLength(1).maxLength(100),
  // None gives an empty space.
  repositoryIds: vine
    .array(vine.number({ strict: true }).withoutDecimals().range([1, MAX_ID]))
    .distinct()
    .maxLength(MAX_REPOSITORIES),
})

export const removeSpaceInput = vine.create({
  /** People read what was not pushed, and delete the space anyway. */
  discard: vine.boolean().optional(),
})
