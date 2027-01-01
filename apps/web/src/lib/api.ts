import { queryOptions } from '@tanstack/react-query'
import { z } from 'zod'

const TIMEOUT = 10_000
/** The API itself waits up to 20 s for the platform. */
const TOKEN_CHECK_TIMEOUT = 25_000

/** Terminal did not answer, or not with what was asked. */
export class ApiError extends Error {}

const refusalOutput = z.object({
  code: z.enum([
    'signed_out',
    'not_found',
    'repository_known',
    'token_refused',
    'token_forbidden',
    'repository_missing',
    'not_git',
    'platform_unreachable',
    'platform_busy',
  ]),
})

export type RefusalCode = z.infer<typeof refusalOutput>['code']

/** Terminal answered that it will not do it, and why. */
export class RefusedError extends ApiError {
  readonly code: RefusalCode

  constructor(path: string, code: RefusalCode) {
    super(`${path} was refused: ${code}`)
    this.code = code
  }
}

type Question = {
  method?: 'POST' | 'PUT' | 'DELETE'
  body?: object
  signal?: AbortSignal
  timeout?: number
}

/** The API answers at the same address as the pages, so the session cookie comes along. */
async function ask<Output>(
  path: string,
  output: z.ZodType<Output>,
  { method, body, signal, timeout = TIMEOUT }: Question = {},
): Promise<Output> {
  const limit = AbortSignal.timeout(timeout)
  try {
    const response = await fetch(path, {
      method,
      headers: { Accept: 'application/json', ...(body && { 'Content-Type': 'application/json' }) },
      body: body && JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, limit]) : limit,
    })
    if (response.ok)
      return output.parse(response.status === 204 ? undefined : await response.json())
    const refusal = refusalOutput.safeParse(await response.json().catch(() => undefined))
    if (refusal.success) throw new RefusedError(path, refusal.data.code)
    throw new Error(`Status ${response.status}`)
  } catch (cause) {
    if (cause instanceof RefusedError) throw cause
    throw new ApiError(`${path} did not answer as expected`, { cause })
  }
}

const healthOutput = z.object({ version: z.string() })

export const healthQuery = queryOptions({
  queryKey: ['health'],
  queryFn: ({ signal }) => ask('/api/health', healthOutput, { signal }),
  staleTime: Number.POSITIVE_INFINITY,
})

const sessionOutput = z.object({
  user: z
    .object({ id: z.number(), name: z.string().nullable(), email: z.string().nullable() })
    .nullable(),
})

export const sessionQuery = queryOptions({
  queryKey: ['session'],
  queryFn: ({ signal }) => ask('/api/session', sessionOutput, { signal }),
})

const signedOutOutput = z.object({ redirectTo: z.url({ protocol: /^https?$/ }) })

/** Closes the session here. Only a real visit to the address it gives closes the other apps. */
export async function signOut(): Promise<string> {
  return (await ask('/auth/logout', signedOutOutput, { method: 'POST' })).redirectTo
}

/** The page of the API that leaves for Coreloom Auth. */
export function signInAddress(returnTo: string): string {
  return `/auth/login?${new URLSearchParams({ return_to: returnTo })}`
}

const repositoryOutput = z.object({
  id: z.number(),
  platform: z.enum(['github', 'gitlab']),
  // It becomes a link. Without HTTPS on this machine only, in development.
  address: z.url({ protocol: /^https?$/ }),
  mainBranch: z.string().nullable(),
  tokenCheckedAt: z.iso.datetime(),
})
const savedOutput = z.object({ repository: repositoryOutput })

export type Repository = z.infer<typeof repositoryOutput>

export const repositoriesQuery = queryOptions({
  queryKey: ['repositories'],
  queryFn: async ({ signal }) => {
    const output = z.object({ repositories: z.array(repositoryOutput) })
    return (await ask('/api/repositories', output, { signal })).repositories
  },
  // Only their owner changes them, and this page reads them again when it does: this is for
  // another tab.
  staleTime: 30_000,
})

export async function addRepository(body: { address: string; token: string }): Promise<Repository> {
  const question = { method: 'POST', body, timeout: TOKEN_CHECK_TIMEOUT } as const
  return (await ask('/api/repositories', savedOutput, question)).repository
}

export async function replaceToken(id: number, token: string): Promise<Repository> {
  const question = { method: 'PUT', body: { token }, timeout: TOKEN_CHECK_TIMEOUT } as const
  return (await ask(`/api/repositories/${id}/token`, savedOutput, question)).repository
}

export function deleteRepository(id: number): Promise<void> {
  return ask(`/api/repositories/${id}`, z.void(), { method: 'DELETE' })
}
