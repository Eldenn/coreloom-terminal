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
import {
  deleteSpace,
  isMoving,
  type Space,
  spacesQuery,
  type Unpushed,
  unpushedIn,
} from '@/lib/api'
import { useAppI18n } from '@/lib/app-i18n'
import { refusalOf } from '@/lib/refusals'

/** Terminal looks for what was not pushed first. Only then can people delete it anyway. */
export function DeleteSpace({
  space,
  onGone,
}: {
  space: Space
  /** Once this row has left the page, with the button that had the focus. */
  onGone: () => void
}) {
  const { spaces: t, refusals, cancel } = useAppI18n().messages
  const trigger = useRef<HTMLButtonElement>(null)
  const cancelButton = useRef<HTMLButtonElement>(null)
  const queryClient = useQueryClient()
  const { mutate, reset, isPending, error } = useMutation({
    mutationFn: (discard: boolean) => deleteSpace(space.id, { discard }),
    // The button under the hand now loses work: the next key must not press it.
    onError: () => cancelButton.current?.focus(),
    // Also when it fails: it may have been deleted from another tab.
    onSettled: () => queryClient.invalidateQueries({ queryKey: spacesQuery.queryKey }),
  })
  const refusal = error && refusalOf(error)
  const unpushed = unpushedIn(error)
  const discard = refusal === 'space_unpushed' || refusal === 'space_unchecked'
  const busy = isMoving(space)
  return (
    <AlertDialog onOpenChange={(open) => open && reset()}>
      <AlertDialogTrigger asChild>
        <Button
          ref={trigger}
          type="button"
          variant="ghost"
          size="sm"
          aria-label={t.deleteOf(space.name)}
          disabled={busy}
        >
          {t.delete}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
        onCloseAutoFocus={(event) => {
          if (trigger.current?.isConnected) return
          event.preventDefault()
          onGone()
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle className="wrap-anywhere">{t.deleteTitle(space.name)}</AlertDialogTitle>
          <AlertDialogDescription>{t.deleteDescription}</AlertDialogDescription>
        </AlertDialogHeader>
        {unpushed ? (
          <UnpushedWork unpushed={unpushed} />
        ) : (
          <FormError message={refusal && refusals[refusal]} />
        )}
        <AlertDialogFooter>
          <AlertDialogCancel ref={cancelButton}>{cancel}</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            // Not `disabled`, which would lose the focus.
            aria-disabled={isPending}
            onClick={(event) => {
              // Stays open until it is done, to say so when it is not.
              event.preventDefault()
              if (!isPending) mutate(discard)
            }}
          >
            {isPending ? t.checking : discard ? t.deleteAnyway : t.delete}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

function UnpushedWork({ unpushed: { repositories, others } }: { unpushed: Unpushed }) {
  const { locale, messages } = useAppI18n()
  const { unpushedTitle, unpushed: t } = messages.spaces
  const list = new Intl.ListFormat(locale, { type: 'conjunction' })
  return (
    <div
      role="alert"
      className="flex flex-col gap-2 rounded-md border border-destructive p-3.5 text-[14px]"
    >
      <strong className="font-semibold">{unpushedTitle}</strong>
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0 wrap-anywhere">
        {repositories.map(({ folder, ...counts }) => (
          <li key={folder}>
            <span className="font-mono text-[13px]">{folder}</span>
            {' — '}
            {list.format(
              (['changes', 'commits', 'stashes'] as const)
                .filter((kind) => counts[kind] > 0)
                .map((kind) => t[kind](counts[kind])),
            )}
          </li>
        ))}
        {others.length > 0 && (
          <li>
            {t.others}
            {' — '}
            <span className="font-mono text-[13px]">{others.join(', ')}</span>
          </li>
        )}
      </ul>
    </div>
  )
}
