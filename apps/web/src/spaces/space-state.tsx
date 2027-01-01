import {
  CirclePauseIcon,
  CirclePlayIcon,
  LoaderCircleIcon,
  type LucideIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import { isMoving, type Space } from '@/lib/api'
import { useAppI18n } from '@/lib/app-i18n'
import { cn } from '@/lib/utils'
import type { Messages } from '@/messages'

/** A word and a shape, then what to know about it. */
export function SpaceState({ space }: { space: Space }) {
  const { spaces: t } = useAppI18n().messages
  const { icon: Icon, className } = lookOf(space)
  const detail = detailOf(space, t)
  return (
    <div role="status" className="flex min-w-0 items-start gap-2">
      <Icon aria-hidden="true" className={cn('mt-0.5 size-4 shrink-0', className)} />
      <div className="min-w-0">
        <span className="font-medium">{t.states[space.state]}</span>
        {detail && <p className="m-0 text-[13px] text-muted-foreground">{detail}</p>}
      </div>
    </div>
  )
}

function lookOf(space: Space): { icon: LucideIcon; className: string } {
  if (isMoving(space)) {
    return { icon: LoaderCircleIcon, className: 'text-primary-text motion-safe:animate-spin' }
  }
  if (space.state === 'running') return { icon: CirclePlayIcon, className: 'text-success' }
  if (space.state === 'paused') {
    return { icon: CirclePauseIcon, className: 'text-muted-foreground' }
  }
  return { icon: TriangleAlertIcon, className: 'text-destructive' }
}

function detailOf(
  { state, step, failure, repositories }: Space,
  t: Messages['spaces'],
): string | null {
  if (state === 'creating') {
    if (step !== 'clone') return step && t.steps[step]
    const next = repositories.find(({ cloned }) => !cloned)
    return next ? t.cloning(next.folder) : null
  }
  if (state === 'pausing') return t.pausingHint
  if (state === 'lost') return t.lostHint
  return failure && t.failures[failure]
}
