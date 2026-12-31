import { useEffect } from 'react'
import { useSidebar } from '@/components/ui/sidebar'

/**
 * On a phone, the side bar covers the page and Coreloom UI leaves it open after a visit. Goes inside
 * AppShell, with the address as its key: each new page mounts it again.
 */
export function MenuCloser() {
  const { setOpenMobile } = useSidebar()
  useEffect(() => setOpenMobile(false), [setOpenMobile])
  return null
}
