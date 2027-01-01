import type Session from '#app/spaces/models/session'

export function serializeSession({ id, tool, createdAt }: Session) {
  return { id, tool, createdAt: createdAt.toISO() }
}
