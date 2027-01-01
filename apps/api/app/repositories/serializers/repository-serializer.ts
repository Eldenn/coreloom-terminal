import type Repository from '#app/repositories/models/repository'

export function serializeRepository({ id, platform, address, mainBranch, updatedAt }: Repository) {
  // ponytail: only a new token changes the row. A column of its own once something else does.
  const tokenCheckedAt = updatedAt.toJSDate().toISOString()
  return { id, platform, address, mainBranch, tokenCheckedAt }
}
