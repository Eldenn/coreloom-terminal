import { useSuspenseQueries } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { PageHeader } from '@/components/app-shell'
import { ScreenError } from '@/components/load-error'
import { repositoriesQuery, spacesQuery } from '@/lib/api'
import { useAppI18n } from '@/lib/app-i18n'
import { NewSpaceForm } from '@/spaces/new-space-form'

export const Route = createFileRoute('/_authed/spaces_/new')({
  loader: ({ context: { queryClient } }) =>
    Promise.all([
      queryClient.ensureQueryData(repositoriesQuery),
      queryClient.ensureQueryData(spacesQuery),
    ]),
  staticData: { crumb: (t) => t.spaces.new },
  component: NewSpace,
  errorComponent: ScreenError,
})

function NewSpace() {
  const { spaces: t } = useAppI18n().messages
  const [{ data: repositories }, { data }] = useSuspenseQueries({
    queries: [repositoriesQuery, spacesQuery],
  })
  const navigate = Route.useNavigate()
  const last = data.spaces[0]?.repositories.map(({ repositoryId }) => repositoryId) ?? []
  return (
    <>
      <PageHeader title={t.new} />
      <NewSpaceForm
        repositories={repositories}
        proposed={repositories.flatMap(({ id }) => (last.includes(id) ? id : []))}
        room={data.room}
        onCreated={() => void navigate({ to: '/spaces' })}
      />
    </>
  )
}
