import type { QueryClient } from '@tanstack/react-query'
import { createRootRouteWithContext, Link, Outlet } from '@tanstack/react-router'
import { SearchX } from 'lucide-react'
import { useEffect } from 'react'
import { LoadError } from '@/components/load-error'
import { MessagePage } from '@/components/message-page'
import { RouterLink } from '@/components/router-link'
import { Button } from '@/components/ui/button'
import { TooltipProvider } from '@/components/ui/tooltip'
import { AppI18nProvider, useAppI18n } from '@/lib/app-i18n'
import { useCrumbs } from '@/lib/crumbs'
import { CoreloomLinkProvider } from '@/lib/link'

function Screens() {
  const { messages } = useAppI18n()
  const names = useCrumbs().map(({ label }) => label)
  const title = [...names.reverse(), messages.brand].join(' · ')

  useEffect(() => {
    document.title = title
  }, [title])

  return (
    <div className="flex min-h-svh flex-col bg-background text-foreground">
      <Outlet />
    </div>
  )
}

function Root() {
  return (
    <AppI18nProvider>
      <CoreloomLinkProvider component={RouterLink}>
        <TooltipProvider>
          <Screens />
        </TooltipProvider>
      </CoreloomLinkProvider>
    </AppI18nProvider>
  )
}

function NotFound() {
  const { notFound } = useAppI18n().messages
  return (
    <main className="flex flex-1 flex-col">
      <MessagePage icon={SearchX} title={notFound.title} description={notFound.description}>
        <Button asChild variant="outline">
          <Link to="/">{notFound.back}</Link>
        </Button>
      </MessagePage>
    </main>
  )
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: Root,
  notFoundComponent: NotFound,
  errorComponent: LoadError,
})
