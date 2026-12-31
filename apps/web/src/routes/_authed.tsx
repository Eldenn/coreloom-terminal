// Everything one needs an account for: visitors go to /login, then back to where they were going.
import { useMutation, useQuery } from '@tanstack/react-query'
import { createFileRoute, Outlet, redirect, useLocation, useRouter } from '@tanstack/react-router'
import { PlusIcon, TriangleAlert } from 'lucide-react'
import { useEffect } from 'react'
import { AppShell } from '@/components/app-shell'
import { CatMark } from '@/components/brand'
import { LanguageMenu } from '@/components/language-menu'
import { LoadError } from '@/components/load-error'
import { MenuCloser } from '@/components/menu-closer'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { sessionQuery, signOut } from '@/lib/api'
import { useAppI18n } from '@/lib/app-i18n'
import { useCrumbs } from '@/lib/crumbs'
import { readLanding } from '@/lib/landing'
import { SCREENS } from '@/lib/screens'

export const Route = createFileRoute('/_authed')({
  beforeLoad: async ({ context, location }) => {
    const { user } = await context.queryClient.ensureQueryData(sessionQuery)
    if (!user) {
      const search = readLanding(window.location.origin, location.href)
      throw redirect({ to: '/login', search, replace: true })
    }
    return { user }
  },
  component: AuthedLayout,
  errorComponent: LoadError,
})

function AuthedLayout() {
  const { messages: t } = useAppI18n()
  const { user } = Route.useRouteContext()
  const { pathname } = useLocation()
  const router = useRouter()
  const crumbs = useCrumbs()
  const leaving = useMutation({
    mutationFn: signOut,
    onSuccess: (address) => window.location.assign(address),
  })

  // Asked again when people come back to the tab: they may have signed out of another app.
  const { data: session } = useQuery(sessionQuery)
  const closed = session?.user === null && leaving.isIdle
  useEffect(() => {
    // Runs `beforeLoad` again, which knows where to send them.
    if (closed) void router.invalidate()
  }, [closed, router])

  const name = user.name ?? user.email ?? t.nameless

  return (
    <AppShell
      workspaces={[{ name: t.brand, plan: t.tagline, logo: <CatMark className="size-full" /> }]}
      user={{ name, email: user.email ?? undefined }}
      onSignOut={() => leaving.mutate()}
      commands={[
        {
          heading: t.goTo,
          items: SCREENS.map(({ name: screen, to, icon }) => ({
            label: t[screen].title,
            icon,
            onSelect: () => void router.navigate({ to }),
          })),
        },
        {
          heading: t.actions,
          items: [
            {
              label: t.spaces.new,
              icon: PlusIcon,
              onSelect: () => void router.navigate({ to: '/spaces/new' }),
            },
          ],
        },
      ]}
      groups={[
        {
          label: t.menu,
          items: SCREENS.map(({ name: screen, to, icon }) => ({
            title: t[screen].title,
            url: to,
            icon,
            isActive: pathname === to || pathname.startsWith(`${to}/`),
          })),
        },
      ]}
      role="navigation"
      aria-label={t.menu}
      breadcrumbs={crumbs}
      headerActions={<LanguageMenu />}
    >
      <MenuCloser key={pathname} />
      {leaving.isError && (
        <Alert variant="destructive">
          <TriangleAlert aria-hidden="true" />
          <AlertTitle>{t.signOutFailed.title}</AlertTitle>
          <AlertDescription>{t.signOutFailed.description}</AlertDescription>
        </Alert>
      )}
      <Outlet />
    </AppShell>
  )
}
