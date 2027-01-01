import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef } from 'react'
import { FormError } from '@/components/form-error'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { deleteRepository, type Repository, repositoriesQuery } from '@/lib/api'
import { useAppI18n } from '@/lib/app-i18n'
import { refusalOf } from '@/lib/refusals'
import { PLATFORM_NAMES, shortAddress } from './addresses'

export function DeleteRepository({
  repository: { id, address, platform },
  onGone,
}: {
  repository: Repository
  /** Once this row has left the page, with the button that had the focus. */
  onGone: () => void
}) {
  const { repositories: t, refusals, cancel } = useAppI18n().messages
  const trigger = useRef<HTMLButtonElement>(null)
  const queryClient = useQueryClient()
  const { mutate, isPending, isError, error } = useMutation({
    mutationFn: () => deleteRepository(id),
    // At once: the list may not come.
    onSuccess: () => {
      queryClient.setQueryData(repositoriesQuery.queryKey, (list) =>
        list?.filter((one) => one.id !== id),
      )
    },
    // Also when it fails: it may have been deleted from another tab.
    onSettled: () => queryClient.invalidateQueries({ queryKey: repositoriesQuery.queryKey }),
  })
  const name = shortAddress(address)
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button ref={trigger} type="button" variant="ghost" size="sm" aria-label={t.deleteOf(name)}>
          {t.delete}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent
        onCloseAutoFocus={(event) => {
          if (trigger.current?.isConnected) return
          event.preventDefault()
          onGone()
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle className="wrap-anywhere">{t.deleteTitle(name)}</AlertDialogTitle>
          <AlertDialogDescription>
            {t.deleteDescription(PLATFORM_NAMES[platform])}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <FormError message={isError ? refusals[refusalOf(error)] : null} />
        <AlertDialogFooter>
          <AlertDialogCancel>{cancel}</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            // Not `disabled`, which would lose the focus.
            aria-disabled={isPending}
            onClick={(event) => {
              // Stays open until it is done, to say so when it is not.
              event.preventDefault()
              if (!isPending) mutate()
            }}
          >
            {t.delete}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
