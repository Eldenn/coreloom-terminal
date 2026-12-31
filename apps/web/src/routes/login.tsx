import { useQuery } from '@tanstack/react-query'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { TriangleAlert } from 'lucide-react'
import { z } from 'zod'
import { Brand } from '@/components/brand'
import { LanguageMenu } from '@/components/language-menu'
import { LoadError } from '@/components/load-error'
import { ThemeMenu } from '@/components/theme-toggle'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { healthQuery, sessionQuery, signInAddress } from '@/lib/api'
import { useAppI18n } from '@/lib/app-i18n'
import { pathWithin, signInError } from '@/lib/landing'

export const Route = createFileRoute('/login')({
  validateSearch: z.object({
    redirect: z
      .string()
      .transform((path) => pathWithin(window.location.origin, path))
      .catch('/')
      .default('/'),
    auth_error: signInError.optional(),
  }),
  beforeLoad: async ({ context, search }) => {
    const { user } = await context.queryClient.ensureQueryData(sessionQuery)
    if (user) throw redirect({ href: search.redirect, replace: true })
  },
  staticData: { crumb: (t) => t.signIn.title },
  component: Login,
  errorComponent: LoadError,
})

function Login() {
  const { messages } = useAppI18n()
  const { signIn: t } = messages
  const { redirect: returnTo, auth_error: reason } = Route.useSearch()
  const { data: health } = useQuery(healthQuery)
  return (
    <>
      <header className="flex items-center justify-between border-b border-border px-4 py-3 md:px-6">
        <Brand />
        <div className="flex items-center gap-1.5">
          <LanguageMenu />
          <ThemeMenu />
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-4 py-8">
        <div className="flex flex-col gap-1 text-center">
          <h1 className="font-display text-[28px] font-semibold tracking-[-0.02em]">{t.title}</h1>
          <p className="text-[14px] text-muted-foreground">{t.description}</p>
        </div>
        {reason && (
          <Alert variant="destructive">
            <TriangleAlert aria-hidden="true" />
            <AlertTitle>{t.errorTitle}</AlertTitle>
            <AlertDescription>{t.errors[reason]}</AlertDescription>
          </Alert>
        )}
        <Button asChild size="lg">
          <a href={signInAddress(returnTo)}>{t.submit}</a>
        </Button>
      </main>
      <footer className="min-h-10 px-4 py-3 text-center text-[13px] text-muted-foreground">
        {health && messages.version(health.version)}
      </footer>
    </>
  )
}
