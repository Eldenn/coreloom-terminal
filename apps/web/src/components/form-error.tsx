import { TriangleAlert } from 'lucide-react'
import { Alert, AlertTitle } from '@/components/ui/alert'

/** Why a form could not be saved, when no field is to blame. */
export function FormError({ message }: { message: string | null }) {
  if (message === null) return null
  return (
    <Alert variant="destructive">
      <TriangleAlert aria-hidden="true" />
      <AlertTitle className="line-clamp-none">{message}</AlertTitle>
    </Alert>
  )
}
