import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { moveSpace, type Space, spacesQuery } from '@/lib/api'
import { useAppI18n } from '@/lib/app-i18n'

/** Pauses or resumes. The same button all along, so that it keeps the focus. */
export function MoveSpace({
  space: { id, name, state },
  onError,
}: {
  space: Space
  onError: (error: Error | null) => void
}) {
  const { spaces: t } = useAppI18n().messages
  const queryClient = useQueryClient()
  const action = state === 'paused' || state === 'resuming' ? 'resume' : 'pause'
  const { mutate, isPending } = useMutation({
    mutationFn: () => moveSpace(id, action),
    onMutate: () => onError(null),
    onError,
    onSettled: () => queryClient.invalidateQueries({ queryKey: spacesQuery.queryKey }),
  })
  const ready = !isPending && (state === 'running' || state === 'paused')
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      aria-label={t[`${action}Of`](name)}
      aria-disabled={!ready}
      className="aria-disabled:opacity-55"
      onClick={() => ready && mutate()}
    >
      {t[action]}
    </Button>
  )
}
