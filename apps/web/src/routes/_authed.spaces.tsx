import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, Link } from '@tanstack/react-router'
import { PlusIcon } from 'lucide-react'
import { useRef } from 'react'
import { PageHeader } from '@/components/app-shell'
import { EmptyScreen } from '@/components/empty-screen'
import { ScreenError } from '@/components/load-error'
import { Button } from '@/components/ui/button'
import { spacesQuery } from '@/lib/api'
import { useAppI18n } from '@/lib/app-i18n'
import { SpaceList } from '@/spaces/space-list'

export const Route = createFileRoute('/_authed/spaces')({
  loader: ({ context }) => context.queryClient.ensureQueryData(spacesQuery),
  staticData: { crumb: (t) => t.spaces.title },
  component: Spaces,
  errorComponent: ScreenError,
})

function Spaces() {
  const { spaces: t } = useAppI18n().messages
  const { spaces, room } = useSuspenseQuery(spacesQuery).data
  const newLink = useRef<HTMLAnchorElement>(null)
  const create = (
    <Button asChild>
      <Link ref={newLink} to="/spaces/new">
        <PlusIcon aria-hidden="true" />
        {t.new}
      </Link>
    </Button>
  )
  if (spaces.length === 0) return <EmptyScreen name="spaces">{create}</EmptyScreen>
  return (
    <>
      <PageHeader title={t.title} description={t.room(room.taken, room.limit)} actions={create} />
      <SpaceList spaces={spaces} onGone={() => newLink.current?.focus()} />
    </>
  )
}
