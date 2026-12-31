import { createFileRoute } from '@tanstack/react-router'
import { EmptyScreen } from '@/components/empty-screen'

export const Route = createFileRoute('/_authed/repositories')({
  staticData: { crumb: (t) => t.repositories.title },
  component: () => <EmptyScreen name="repositories" />,
})
