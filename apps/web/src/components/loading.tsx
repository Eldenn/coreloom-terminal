import { Spinner } from '@/components/ui/spinner'

export function Loading() {
  return (
    <div className="flex flex-1 items-center justify-center">
      <Spinner />
    </div>
  )
}
