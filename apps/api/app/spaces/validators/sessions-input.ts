import vine from '@vinejs/vine'

export const createSessionInput = vine.create({
  // The agent comes with the space.
  tool: vine.enum(['shell'] as const),
})
