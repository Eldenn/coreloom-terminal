import type { Repository } from '@/lib/api'

type Platform = Repository['platform']

export const PLATFORM_NAMES = {
  github: 'GitHub',
  gitlab: 'GitLab',
} as const satisfies Record<Platform, string>

// The rules of apps/api/app/repositories/validators/repositories-input.ts.
const MAX_LENGTH = 500
const ADDRESS = /^https:\/\/[\w-]+(\.[\w-]+)*(:\d{1,5})?(\/(?!\.{1,2}(\/|$))[\w.~-]+){2,}\/?$/i

/** The address of a repository as the API keeps it, or null when it would refuse it. */
export function readAddress(value: string): string | null {
  const address = value.trim()
  const url = address.length <= MAX_LENGTH && ADDRESS.test(address) ? URL.parse(address) : null
  if (url === null) return null
  return `${url.origin}${url.pathname.replace(/\/$/, '').replace(/(?<=[^/])\.git$/, '')}`
}

/** Without what is the same everywhere: `gitlab.example.com/team/app`. */
export const shortAddress = (address: string) => address.replace(/^https?:\/\//, '')

const TOKEN_NAME = 'Coreloom Terminal'

type HelpPages = {
  /** Where to create a token limited to this repository. */
  token: string
  /** Where to protect its main branch. */
  protection: string
} & (
  | { platform: 'github' }
  /** `personalToken` opens every project of the person: for who cannot create the other one. */
  | { platform: 'gitlab'; personalToken: string }
)

/** The pages of the platform where people prepare a repository, from what `readAddress` gave. */
export function helpPages(address: string): HelpPages {
  const { origin, hostname, pathname } = new URL(address)
  if (hostname === 'github.com') {
    // https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens#pre-filling-fine-grained-personal-access-token-details-using-url-parameters
    const chosen = new URLSearchParams({
      name: TOKEN_NAME,
      target_name: pathname.split('/')[1] ?? '',
      contents: 'write',
      pull_requests: 'write',
    })
    return {
      platform: 'github',
      token: `${origin}/settings/personal-access-tokens/new?${chosen}`,
      protection: `${address}/settings/branches`,
    }
  }
  const chosen = new URLSearchParams({ name: TOKEN_NAME, scopes: 'write_repository' })
  return {
    platform: 'gitlab',
    token: `${address}/-/settings/access_tokens`,
    personalToken: `${origin}/-/user_settings/personal_access_tokens?${chosen}`,
    protection: `${address}/-/settings/repository`,
  }
}
