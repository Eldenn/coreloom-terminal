import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef } from 'react'
import { z } from 'zod'
import { FormError } from '@/components/form-error'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogFooter } from '@/components/ui/dialog'
import { useAppForm } from '@/components/ui/form'
import {
  addRepository,
  type RefusalCode,
  type Repository,
  replaceToken,
  repositoriesQuery,
} from '@/lib/api'
import { useAppI18n } from '@/lib/app-i18n'
import { refusalOf } from '@/lib/refusals'
import type { Messages } from '@/messages'
import { readAddress } from './addresses'
import { TokenHelp } from './token-help'

/** The field to look at, when one is to blame. */
const BLAMED: Partial<Record<RefusalCode | 'unknown', 'address' | 'token'>> = {
  repository_known: 'address',
  repository_missing: 'address',
  not_git: 'address',
  token_refused: 'token',
  token_forbidden: 'token',
}

/** The rules of apps/api/app/repositories/validators/repositories-input.ts. */
function repositorySchema({ repositories: t }: Messages, replacing: boolean) {
  const address = z.string()
  return z.object({
    // Nobody can correct the one that is already there.
    address: replacing
      ? address
      : address.refine((value) => readAddress(value) !== null, t.addressWrong),
    token: z
      .string()
      .trim()
      .regex(/^[\x21-\x7e]{1,500}$/, t.tokenWrong),
  })
}

/** Adds a repository, or gives another token to the one it receives. */
export function RepositoryForm({
  repository,
  onSaved,
  onMissing,
}: {
  repository?: Repository
  onSaved: (saved: Repository) => void
  /** The one it receives was deleted from another tab. */
  onMissing?: () => void
}) {
  const { messages } = useAppI18n()
  const { repositories: t, cancel, refusals } = messages
  const formRef = useRef<HTMLFormElement>(null)
  const queryClient = useQueryClient()
  const saving = useMutation({
    mutationFn: (values: { address: string; token: string }) =>
      repository ? replaceToken(repository.id, values.token) : addRepository(values),
    onSuccess: (saved) => {
      // At once: the form of a space only keeps the ones of the list, which may not come.
      if (!repository) {
        queryClient.setQueryData(
          repositoriesQuery.queryKey,
          (list) => list && [...list.filter(({ id }) => id !== saved.id), saved],
        )
      }
      return queryClient.invalidateQueries({ queryKey: repositoriesQuery.queryKey })
    },
    // It may have been added from another tab, or saved without an answer. For a new token, the row
    // may leave with this form and its message: whoever closes the form reads the list again.
    onError: () => {
      void queryClient.invalidateQueries({
        queryKey: repositoriesQuery.queryKey,
        refetchType: repository && formRef.current ? 'none' : 'active',
      })
    },
    // It holds the token: gone with the form.
    gcTime: 0,
  })
  const form = useAppForm({
    defaultValues: { address: repository?.address ?? '', token: '' },
    validators: { onChange: repositorySchema(messages, repository !== undefined) },
    onSubmit: ({ value }) =>
      // These two only run while the form is there: people may have closed it since.
      saving.mutate(value, {
        onSuccess: onSaved,
        onError: (error) => {
          if (refusalOf(error) === 'not_found') onMissing?.()
          const fields = formRef.current?.elements
          const blamed = fields?.namedItem(BLAMED[refusalOf(error)] ?? 'token')
          const field = blamed ?? fields?.namedItem('token')
          if (field instanceof HTMLElement) field.focus()
        },
      }),
  })
  // Beside the fields and not in the state of the form, which would refuse the same values again:
  // people give more rights to the same token.
  const refusal = saving.isError ? refusalOf(saving.error) : null
  const refusalOn = (place: 'address' | 'token' | undefined) =>
    refusal !== null && BLAMED[refusal] === place ? refusals[refusal] : null
  return (
    <form
      ref={formRef}
      noValidate
      className="flex min-w-0 flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      {!repository && (
        <form.AppField name="address">
          {(field) => (
            <field.TextField
              label={t.address}
              description={t.addressHint}
              type="url"
              autoComplete="off"
              spellCheck={false}
            />
          )}
        </form.AppField>
      )}
      <Refusal message={refusalOn('address')} />
      <form.Subscribe selector={({ values }) => readAddress(values.address)}>
        {(address) => address !== null && <TokenHelp address={address} />}
      </form.Subscribe>
      <form.AppField name="token">
        {(field) => (
          <field.TextField
            label={t.token}
            description={t.tokenHint}
            type="password"
            autoComplete="off"
            spellCheck={false}
          />
        )}
      </form.AppField>
      <Refusal message={refusalOn('token')} />
      <Refusal message={refusalOn(undefined)} />
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="ghost">
            {cancel}
          </Button>
        </DialogClose>
        <form.AppForm>
          <form.SubmitButton pending={saving.isPending} pendingLabel={t.checking}>
            {repository ? t.replace : t.addSubmit}
          </form.SubmitButton>
        </form.AppForm>
      </DialogFooter>
    </form>
  )
}

function Refusal({ message }: { message: string | null }) {
  if (message === null) return null
  return (
    <div ref={reveal}>
      <FormError message={message} />
    </div>
  )
}

/** With the help, the form can be taller than the screen, and this may show outside of it. */
function reveal(element: HTMLDivElement | null) {
  element?.scrollIntoView({ block: 'center' })
}
