import { createFileRoute } from '@tanstack/react-router'
import { EmptyScreen } from '@/components/empty-screen'

export const Route = createFileRoute('/_authed/settings')({
  staticData: { crumb: (t) => t.settings.title },
  component: () => <EmptyScreen name="settings" />,
})
