import { queryOptions } from '@tanstack/react-query'
import { z } from 'zod'

const TIMEOUT = 10_000

/** Terminal did not answer, or not with what was asked. */
export class ApiError extends Error {}

/** The API answers at the same address as the pages, so the session cookie comes along. */
async function ask<Output>(
  path: string,
  output: z.ZodType<Output>,
  init: RequestInit = {},
): Promise<Output> {
  const timeout = AbortSignal.timeout(TIMEOUT)
  try {
    const response = await fetch(path, {
      ...init,
      headers: { Accept: 'application/json' },
      signal: init.signal ? AbortSignal.any([init.signal, timeout]) : timeout,
    })
    if (!response.ok) throw new Error(`Status ${response.status}`)
    return output.parse(await response.json())
  } catch (cause) {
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
