import type Space from '#app/spaces/models/space'

export function serializeSpace({
  id,
  name,
  branch,
  state,
  step,
  failure,
  createdAt,
  repositories,
}: Space) {
  return {
    id,
    name,
    branch,
    state,
    step,
    failure,
    createdAt: createdAt.toISO(),
    repositories: repositories.map(({ repositoryId, address, folder, cloned }) => ({
      repositoryId,
      address,
      folder,
      cloned,
    })),
  }
}
