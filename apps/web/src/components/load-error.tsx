import { useQueryClient } from '@tanstack/react-query'
import { type ErrorComponentProps, useRouter } from '@tanstack/react-router'
import { TriangleAlert, Unplug } from 'lucide-react'
import { useState } from 'react'
import { MessagePage } from '@/components/message-page'
import { Button } from '@/components/ui/button'
import { ApiError } from '@/lib/api'
import { useAppI18n } from '@/lib/app-i18n'

/** In place of a page that could not be shown. */
export function LoadError(props: ErrorComponentProps) {
  return (
    <main className="flex flex-1 flex-col">
      <ScreenError {...props} />
    </main>
  )
}

/** In place of a screen, within the menu: the page around it already has its `main`. */
export function ScreenError({ error }: ErrorComponentProps) {
  const { unreachable, broken, retry } = useAppI18n().messages
  const router = useRouter()
  const queryClient = useQueryClient()
  const [retrying, setRetrying] = useState(false)
  const silent = error instanceof ApiError
  const { title, description } = silent ? unreachable : broken

  const tryAgain = async () => {
    setRetrying(true)
    await queryClient.resetQueries()
    await router.invalidate()
    setRetrying(false)
  }

  return (
    <MessagePage icon={silent ? Unplug : TriangleAlert} title={title} description={description}>
      <Button type="button" variant="outline" disabled={retrying} onClick={() => void tryAgain()}>
        {retry}
      </Button>
    </MessagePage>
  )
}
