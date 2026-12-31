import type { Identity } from '@coreloom-auth/adonis'
import User from '#app/users/models/user'

/**
 * The account of someone who signed in, made on their first visit. Coreloom Auth holds their name
 * and their email: Terminal keeps the ones of the last sign-in.
 */
export async function rememberPerson({ logtoId, email, name }: Identity): Promise<User> {
  const now = new Date()
  // One statement: two first visits at once give one account.
  await User.query()
    .client.insertQuery()
    .table(User.table)
    .insert({ logto_id: logtoId, email, name, created_at: now, updated_at: now })
    .onConflict('logto_id')
    .merge(['email', 'name', 'updated_at'])
  return User.findByOrFail('logtoId', logtoId)
}
