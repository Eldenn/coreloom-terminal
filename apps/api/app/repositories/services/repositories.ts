import encryption from '@adonisjs/core/services/encryption'
import Repository, { type Platform } from '#app/repositories/models/repository'
import { checkToken } from '#app/repositories/services/check-token'
import { isUniqueViolation } from '#app/shared/database/pg-error'
import { Refusal } from '#app/shared/exceptions/refusal'
import type User from '#app/users/models/user'

/** So that nothing else that Terminal encrypts can be taken for a token. */
const PURPOSE = 'repository-token'
// ponytail: far more than one person uses. Pages when someone gets there.
const MAX_LISTED = 500

export function listRepositories(user: User): Promise<Repository[]> {
  return Repository.query().where('userId', user.id).orderBy('address').limit(MAX_LISTED)
}

export async function addRepository(
  user: User,
  { address, token }: { address: string; token: string },
): Promise<Repository> {
  const mainBranch = await checkToken(address, token)
  try {
    return await Repository.create({
      userId: user.id,
      platform: platformOf(address),
      address,
      mainBranch,
      encryptedToken: encrypt(token),
    })
  } catch (error) {
    if (!isUniqueViolation(error)) throw error
    throw new Refusal('repository_known', 'This repository is already there')
  }
}

/** The main branch may have changed since: it is read again. */
export async function replaceToken(user: User, id: number, token: string): Promise<Repository> {
  const repository = await findRepository(user, id)
  const mainBranch = await checkToken(repository.address, token)
  return repository.merge({ mainBranch, encryptedToken: encrypt(token) }).save()
}

export async function deleteRepository(user: User, id: number): Promise<void> {
  await (await findRepository(user, id)).delete()
}

async function findRepository(user: User, id: number): Promise<Repository> {
  const repository = await Repository.query().where({ userId: user.id, id }).first()
  if (!repository) throw new Refusal('not_found', 'This repository does not exist')
  return repository
}

/** There is only one GitHub, while GitLab runs on many servers. */
function platformOf(address: string): Platform {
  return new URL(address).hostname === 'github.com' ? 'github' : 'gitlab'
}

function encrypt(token: string): string {
  return encryption.encrypt(token, undefined, PURPOSE)
}
