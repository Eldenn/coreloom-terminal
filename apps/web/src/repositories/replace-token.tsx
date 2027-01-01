import { useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogTrigger } from '@/components/ui/dialog'
import { type Repository, repositoriesQuery } from '@/lib/api'
import { useAppI18n } from '@/lib/app-i18n'
import { shortAddress } from './addresses'
import { RepositoryDialog } from './repository-dialog'
import { RepositoryForm } from './repository-form'

export function ReplaceToken({
  repository,
  onGone,
}: {
  repository: Repository
  /** Once this row has left the page, with the button that had the focus. */
  onGone: () => void
}) {
  const { repositories: t } = useAppI18n().messages
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const missing = useRef(false)
  const queryClient = useQueryClient()
  const { queryKey } = repositoriesQuery
  const name = shortAddress(repository.address)
  const change = (next: boolean) => {
    if (!next && missing.current) {
      // The dialog leaves with its row.
      queryClient.setQueryData(queryKey, (list) => list?.filter(({ id }) => id !== repository.id))
      void queryClient.invalidateQueries({ queryKey })
      return
    }
    setOpen(next)
    // A failure made it stale: see the form.
    if (!next) void queryClient.refetchQueries({ queryKey, stale: true })
  }
  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogTrigger asChild>
        <Button
          ref={trigger}
          type="button"
          variant="outline"
          size="sm"
          aria-label={t.replaceOf(name)}
        >
          {t.replace}
        </Button>
      </DialogTrigger>
      <RepositoryDialog
        title={t.replace}
        description={t.replaceDescription(name)}
        onCloseAutoFocus={(event) => {
          if (trigger.current?.isConnected) return
          event.preventDefault()
          onGone()
        }}
      >
        <RepositoryForm
          repository={repository}
          onSaved={() => setOpen(false)}
          onMissing={() => {
            missing.current = true
          }}
        />
      </RepositoryDialog>
    </Dialog>
  )
}
