import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import { PlusIcon } from 'lucide-react'
import { useRef } from 'react'
import { z } from 'zod'
import { PageHeader } from '@/components/app-shell'
import { EmptyScreen } from '@/components/empty-screen'
import { ScreenError } from '@/components/load-error'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { repositoriesQuery } from '@/lib/api'
import { useAppI18n } from '@/lib/app-i18n'
import { RepositoryDialog } from '@/repositories/repository-dialog'
import { RepositoryForm } from '@/repositories/repository-form'
import { RepositoryList } from '@/repositories/repository-list'

export const Route = createFileRoute('/_authed/repositories')({
  validateSearch: z.object({ new: z.literal(true).optional().catch(undefined) }),
  loader: ({ context }) => context.queryClient.ensureQueryData(repositoriesQuery),
  staticData: { crumb: (t) => t.repositories.title },
  component: Repositories,
  errorComponent: ScreenError,
})

function Repositories() {
  const { repositories: t } = useAppI18n().messages
  const { data: repositories } = useSuspenseQuery(repositoriesQuery)
  const { new: adding = false } = Route.useSearch()
  const navigate = Route.useNavigate()
  const addLink = useRef<HTMLAnchorElement>(null)
  const focusAdd = () => addLink.current?.focus()
  const close = () => void navigate({ search: {}, replace: true })
  const add = (
    <Button asChild>
      <Link ref={addLink} to="/repositories" search={{ new: true }}>
        <PlusIcon aria-hidden="true" />
        {t.add}
      </Link>
    </Button>
  )
  return (
    <>
      {repositories.length === 0 ? (
        <EmptyScreen name="repositories">{add}</EmptyScreen>
      ) : (
        <>
          <PageHeader title={t.title} actions={add} />
          <RepositoryList repositories={repositories} onGone={focusAdd} />
        </>
      )}
      <Dialog open={adding} onOpenChange={(open) => open || close()}>
        <RepositoryDialog
          title={t.add}
          description={t.addDescription}
          onCloseAutoFocus={(event) => {
            // The page may have opened with this dialog: nothing had the focus before.
            event.preventDefault()
            focusAdd()
          }}
        >
          <RepositoryForm onSaved={close} />
        </RepositoryDialog>
      </Dialog>
    </>
  )
}
