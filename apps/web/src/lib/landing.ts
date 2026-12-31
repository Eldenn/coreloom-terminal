import { z } from 'zod'

/** The reasons @coreloom-auth/adonis gives, that Terminal has words for. */
export const signInError = z.enum(['cancelled', 'expired', 'failed']).catch('failed')

/** Where someone was going, and why their sign-in failed when it did: both are in the address. */
export type Landing = { redirect: string; auth_error?: z.infer<typeof signInError> }

const HOME = '/'

/** A path of Terminal, whatever the address says: it must not lead to another site. */
export function pathWithin(origin: string, path: string): string {
  if (!URL.canParse(path, origin)) return HOME
  const url = new URL(path, origin)
  // The sign-in page would lead to itself.
  return url.origin === origin && url.pathname !== '/login'
    ? `${url.pathname}${url.search}${url.hash}`
    : HOME
}

/** Coreloom Auth's answer comes back on the page people wanted: takes it out of its address. */
export function readLanding(origin: string, href: string): Landing {
  const url = new URL(pathWithin(origin, href), origin)
  const error = url.searchParams.get('auth_error')
  url.searchParams.delete('auth_error')
  const redirect = pathWithin(origin, url.href)
  return error === null ? { redirect } : { redirect, auth_error: signInError.parse(error) }
}
