import {
  type GitService,
  notGit,
  readCapabilities,
} from '#app/repositories/services/read-advertisement'
import { Refusal } from '#app/shared/exceptions/refusal'
import { HttpStatus } from '#app/shared/http/http-status'

/** For both questions together. */
const TIMEOUT = 20_000
const HEAD = 'symref=HEAD:refs/heads/'
/** What `git check-ref-format` refuses, and a dash at the start, which reads as an option. */
const NOT_A_BRANCH = /^[-/.]|[\p{Cc} ~^:?*[\\\uFFFD]|\.\.|@\{|\/\/|[/.]$/u
const MAX_BRANCH = 255

/**
 * Asks a repository what Git asks before a push, then before a clone. Nothing is pushed: a branch
 * that is protected can still refuse a push later. Returns the main branch, or null without one.
 */
export async function checkToken(address: string, token: string): Promise<string | null> {
  const signal = AbortSignal.timeout(TIMEOUT)
  await ask(address, token, 'git-receive-pack', signal)
  const capabilities = await ask(address, token, 'git-upload-pack', signal)
  const branch = capabilities.find((one) => one.startsWith(HEAD))?.slice(HEAD.length)
  if (branch === undefined) return null
  if (branch === '' || branch.length > MAX_BRANCH || NOT_A_BRANCH.test(branch)) throw notGit()
  return branch
}

async function ask(
  address: string,
  token: string,
  service: GitService,
  signal: AbortSignal,
): Promise<string[]> {
  try {
    const response = await fetch(`${address}.git/info/refs?service=${service}`, {
      headers: {
        // GitHub and GitLab only read the token: any name will do.
        authorization: `Basic ${Buffer.from(`x-access-token:${token}`).toString('base64')}`,
        // Some platforms only speak Git to what looks like it.
        'user-agent': 'git/coreloom-terminal',
      },
      // The token would travel to the other address.
      redirect: 'manual',
      signal,
    })
    if (response.status !== HttpStatus.Ok) {
      await response.body?.cancel()
      throw refusalFor(response)
    }
    return await readCapabilities(response, service)
  } catch (error) {
    if (error instanceof Refusal) throw error
    throw new Refusal('platform_unreachable', 'The platform did not answer', { cause: error })
  }
}

/** Says no more than the status does: a platform may hide a missing right behind another one. */
function refusalFor({ status, headers }: Response): Refusal {
  if (status === HttpStatus.Unauthorized) {
    return new Refusal('token_refused', 'The platform refused the token')
  }
  if (status === HttpStatus.NotFound) {
    return new Refusal(
      'repository_missing',
      'The platform does not find this repository, or hides it',
    )
  }
  const limited = headers.get('x-ratelimit-remaining') === '0' || headers.has('retry-after')
  if (status === HttpStatus.TooManyRequests || limited) {
    return new Refusal('platform_busy', 'The platform asks to wait')
  }
  if (status === HttpStatus.Forbidden) {
    return new Refusal('token_forbidden', 'The platform does not let this token read and push here')
  }
  if (status >= HttpStatus.InternalServerError) {
    return new Refusal('platform_unreachable', `The platform answered ${status}`)
  }
  return notGit()
}
