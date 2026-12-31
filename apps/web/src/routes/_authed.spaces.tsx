import { createFileRoute } from '@tanstack/react-router'
import { EmptyScreen } from '@/components/empty-screen'

export const Route = createFileRoute('/_authed/spaces')({
  staticData: { crumb: (t) => t.spaces.title },
  component: () => <EmptyScreen name="spaces" />,
})
