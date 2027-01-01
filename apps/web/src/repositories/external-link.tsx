import { ExternalLinkIcon } from 'lucide-react'
import type { ReactNode } from 'react'

/** `href` has to be checked before: it is only read here. */
export function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="rounded-sm text-primary-text underline underline-offset-4 outline-none wrap-anywhere focus-visible:ring-[3px] focus-visible:ring-ring"
    >
      {children}
      <ExternalLinkIcon aria-hidden="true" className="ml-1 inline size-3.5 align-[-2px]" />
    </a>
  )
}
