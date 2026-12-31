import type Repository from '#app/repositories/models/repository'

export function serializeRepository({ id, platform, address, mainBranch }: Repository) {
  return { id, platform, address, mainBranch }
}
