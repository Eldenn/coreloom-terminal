import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { PlusIcon } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { z } from 'zod'
import { FormError } from '@/components/form-error'
import { Button } from '@/components/ui/button'
import { CheckboxCard } from '@/components/ui/choice-card'
import { Dialog } from '@/components/ui/dialog'
import { FieldError } from '@/components/ui/field'
import { useAppForm } from '@/components/ui/form'
import { createSpace, type Repository, repositoriesQuery, type Space, spacesQuery } from '@/lib/api'
import { useAppI18n } from '@/lib/app-i18n'
import { refusalOf } from '@/lib/refusals'
import { shortAddress } from '@/repositories/addresses'
import { RepositoryDialog } from '@/repositories/repository-dialog'
import { RepositoryForm } from '@/repositories/repository-form'

export function NewSpaceForm({
  repositories,
  proposed,
  room,
  onCreated,
}: {
  repositories: Repository[]
  /** The repositories of the last space: people often go on with the same ones. */
  proposed: number[]
  room: { taken: number; limit: number }
  onCreated: (space: Space) => void
}) {
  const { spaces: t, repositories: r, refusals, cancel } = useAppI18n().messages
  const [adding, setAdding] = useState(false)
  const addButton = useRef<HTMLButtonElement>(null)
  const tooManyId = useId()
  const queryClient = useQueryClient()
  // One of them may have been deleted from another tab.
  const stillThere = (ids: number[]) =>
    ids.filter((id) => repositories.some((repository) => repository.id === id))
  const creating = useMutation({
    mutationFn: createSpace,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: spacesQuery.queryKey }),
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: repositoriesQuery.queryKey })
      void queryClient.invalidateQueries({ queryKey: spacesQuery.queryKey })
    },
  })
  const refusal = creating.isError ? refusalOf(creating.error) : null
  const form = useAppForm({
    defaultValues: { name: '', repositoryIds: proposed },
    validators: {
      // The rules of apps/api/app/spaces/validators/spaces-input.ts.
      onChange: z.object({
        name: z.string().trim().min(1, t.nameWrong).max(100, t.nameWrong),
        repositoryIds: z
          .array(z.number())
          .refine((ids) => stillThere(ids).length <= 10, t.repositoriesWrong),
      }),
    },
    onSubmit: ({ value: { name, repositoryIds } }) =>
      creating.mutate({ name, repositoryIds: stillThere(repositoryIds) }, { onSuccess: onCreated }),
  })
  return (
    <>
      <form
        noValidate
        className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]"
        onSubmit={(event) => {
          event.preventDefault()
          // Fewer repositories may be there since the last change: an error may no longer hold.
          void form.validate('change')
          void form.handleSubmit()
        }}
      >
        <div className="flex min-w-0 flex-col gap-6">
          <form.AppField name="name">
            {(field) => (
              <field.TextField
                label={t.name}
                description={t.nameHint}
                autoComplete="off"
                maxLength={100}
              />
            )}
          </form.AppField>
          <form.Field name="repositoryIds">
            {(field) => (
              <fieldset
                // Where the form puts the focus when it is not valid.
                data-slot="field"
                data-invalid={!field.state.meta.isValid || undefined}
                aria-describedby={field.state.meta.isValid ? undefined : tooManyId}
                className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0"
              >
                <legend className="mb-1 p-0 text-[13px] font-medium">{t.repositories}</legend>
                <p className="m-0 text-[13px] text-muted-foreground">
                  {repositories.length === 0 ? t.noRepositories : t.repositoriesHint}
                </p>
                <div className="grid gap-3 md:grid-cols-2">
                  {repositories.map(({ id, address, mainBranch }) => (
                    <CheckboxCard
                      key={id}
                      className="wrap-anywhere"
                      title={shortAddress(address)}
                      description={mainBranch === null ? r.noBranch : r.mainBranch(mainBranch)}
                      checked={field.state.value.includes(id)}
                      onCheckedChange={(checked) =>
                        field.handleChange((ids) =>
                          checked ? [...ids, id] : ids.filter((one) => one !== id),
                        )
                      }
                    />
                  ))}
                </div>
                {!field.state.meta.isValid && (
                  <FieldError id={tooManyId}>{t.repositoriesWrong}</FieldError>
                )}
                <Button
                  ref={addButton}
                  type="button"
                  variant="outline"
                  className="self-start"
                  onClick={() => setAdding(true)}
                >
                  <PlusIcon aria-hidden="true" />
                  {repositories.length === 0 ? r.add : t.addRepository}
                </Button>
              </fieldset>
            )}
          </form.Field>
        </div>
        <section
          aria-labelledby="summary"
          className="flex flex-col gap-4 rounded-md border border-border bg-card p-4 text-[14px]"
        >
          <h2 id="summary" className="m-0 text-[15px] font-semibold">
            {t.summary}
          </h2>
          <dl className="m-0 flex flex-col gap-3">
            <Line term={t.memory} value={t.memoryValue} />
            <Line term={t.after} value={t.afterValue(room.taken + 1, room.limit)} />
            <Line term={t.network} value={t.networkValue} />
          </dl>
          <FormError
            message={
              refusal
                ? refusal === 'not_found'
                  ? t.repositoryGone
                  : refusals[refusal]
                : room.taken >= room.limit
                  ? refusals.spaces_limit
                  : null
            }
          />
          <form.AppForm>
            <form.SubmitButton pending={creating.isPending} pendingLabel={t.creating}>
              {t.create}
            </form.SubmitButton>
          </form.AppForm>
          <Button asChild variant="ghost">
            <Link to="/spaces">{cancel}</Link>
          </Button>
        </section>
      </form>
      {/* Beside the form: a submit would go up from one to the other. */}
      <Dialog open={adding} onOpenChange={setAdding}>
        <RepositoryDialog
          title={r.add}
          description={r.addDescription}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            addButton.current?.focus()
          }}
        >
          <RepositoryForm
            onSaved={({ id }) => {
              form.setFieldValue('repositoryIds', (ids) => [...ids, id])
              setAdding(false)
            }}
          />
        </RepositoryDialog>
      </Dialog>
    </>
  )
}

function Line({ term, value }: { term: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted-foreground">{term}</dt>
      <dd className="m-0 text-right">{value}</dd>
    </div>
  )
}
