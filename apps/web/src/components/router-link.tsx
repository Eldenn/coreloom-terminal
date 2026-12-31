import { useRouter } from '@tanstack/react-router'
import type { LinkProps } from '@/lib/link'

/**
 * Lets the blocks of Coreloom UI, which only know an address, change page without reloading it.
 * In our own code, use the typed `Link` of TanStack Router instead.
 */
export function RouterLink({ href, onClick, children, ...props }: LinkProps) {
  const { history } = useRouter()
  return (
    <a
      {...props}
      href={href}
      onClick={(event) => {
        onClick?.(event)
        // A new tab or window is up to the browser.
        const modified = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
        if (event.defaultPrevented || event.button !== 0 || modified) return
        event.preventDefault()
        history.push(href)
      }}
    >
      {children}
    </a>
  )
}
