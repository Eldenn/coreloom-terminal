import type { WithToken } from '#app/repositories/services/repositories'

/** Where the tokens are in a space, from its home folder. */
export const CREDENTIALS = '.git-credentials'
export const CONFIG = '.config/git/config'

/** What `git credential-store` reads. Each token only answers for the address of its repository. */
export function credentialsFor(repositories: readonly WithToken[]): string {
  return repositories
    .map(({ repository, token }) => {
      const url = new URL(`${repository.address}.git`)
      url.username = 'x-access-token'
      url.password = token
      return `${url.href}\n`
    })
    .join('')
}

/** Commits are signed with the name of the person: the tool works for them. */
export function configFor({ name, email }: { name: string | null; email: string | null }): string {
  const lines = [
    '[credential]',
    'helper = store',
    // Without it, a token would answer for every repository of its platform.
    'useHttpPath = true',
    '[push]',
    'autoSetupRemote = true',
  ]
  if (email !== null)
    lines.push('[user]', `name = ${quote(name ?? email)}`, `email = ${quote(email)}`)
  return `${lines.join('\n')}\n`
}

function quote(value: string): string {
  return `"${value.replace(/\p{Cc}/gu, ' ').replace(/["\\]/g, '\\$&')}"`
}
