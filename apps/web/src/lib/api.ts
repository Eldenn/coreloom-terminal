import { queryOptions } from '@tanstack/react-query'
import { z } from 'zod'

const TIMEOUT = 10_000
/** The API itself waits up to 20 s for the platform. */
const TOKEN_CHECK_TIMEOUT = 25_000
/** The API may wait for memory, then reads each repository of the space. */
const DELETE_SPACE_TIMEOUT = 60_000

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
    'space_busy',
    'spaces_limit',
    'space_unpushed',
    'space_unchecked',
    'e2b_unavailable',
    'spaces_unavailable',
  ]),
  details: z.unknown().optional(),
})

export type RefusalCode = z.infer<typeof refusalOutput>['code']

/** Terminal answered that it will not do it, and why. */
export class RefusedError extends ApiError {
  readonly code: RefusalCode
  readonly details: unknown

  constructor(path: string, { code, details }: z.infer<typeof refusalOutput>) {
    super(`${path} was refused: ${code}`)
    this.code = code
    this.details = details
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
    if (refusal.success) throw new RefusedError(path, refusal.data)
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

const spaceOutput = z.object({
  id: z.number(),
  name: z.string(),
  branch: z.string(),
  state: z.enum([
    'creating',
    'running',
    'pausing',
    'paused',
    'resuming',
    'deleting',
    'failed',
    'lost',
  ]),
  step: z.enum(['image', 'start', 'clone']).nullable(),
  failure: z
    .enum([
      'e2b_unreachable',
      'e2b_key_refused',
      'no_memory',
      'token_refused',
      'clone_failed',
      'interrupted',
      'unexpected',
    ])
    .nullable(),
  createdAt: z.iso.datetime({ offset: true }),
  repositories: z.array(
    z.object({
      repositoryId: z.number().nullable(),
      address: z.string(),
      folder: z.string(),
      cloned: z.boolean(),
    }),
  ),
})
const spacesOutput = z.object({
  spaces: z.array(spaceOutput),
  room: z.object({ taken: z.number(), limit: z.number() }),
})

export type Space = z.infer<typeof spaceOutput>

const MOVING: readonly Space['state'][] = ['creating', 'pausing', 'resuming', 'deleting']

/** Its state will change by itself. */
export const isMoving = ({ state }: Space) => MOVING.includes(state)

export const spacesQuery = queryOptions({
  queryKey: ['spaces'],
  queryFn: ({ signal }) => ask('/api/spaces', spacesOutput, { signal }),
  // Only while something happens. The states of the tools will need a stream: see #7.
  refetchInterval: ({ state }) => (state.data?.spaces.some(isMoving) ? 1000 : false),
})

export async function createSpace(body: { name: string; repositoryIds: number[] }): Promise<Space> {
  const output = z.object({ space: spaceOutput })
  return (await ask('/api/spaces', output, { method: 'POST', body })).space
}

export async function moveSpace(id: number, action: 'pause' | 'resume'): Promise<void> {
  await ask(`/api/spaces/${id}/${action}`, z.unknown(), { method: 'POST' })
}

/** Refused with what was not pushed, unless people `discard` it. */
export function deleteSpace(id: number, { discard }: { discard: boolean }): Promise<void> {
  const question = { method: 'DELETE', timeout: DELETE_SPACE_TIMEOUT } as const
  return ask(`/api/spaces/${id}${discard ? '?discard=true' : ''}`, z.void(), question)
}

const unpushedOutput = z.object({
  repositories: z.array(
    z.object({
      folder: z.string(),
      changes: z.number(),
      commits: z.number(),
      stashes: z.number(),
    }),
  ),
  others: z.array(z.string()),
  /** The files that Git ignores, such as `app/.env.local`. */
  ignored: z.array(z.string()).default([]),
})

export type Unpushed = z.infer<typeof unpushedOutput>

/** What a refusal to delete a space says that people would lose. */
export function unpushedIn(error: unknown): Unpushed | null {
  if (!(error instanceof RefusedError) || error.code !== 'space_unpushed') return null
  return unpushedOutput.safeParse(error.details).data ?? null
}
