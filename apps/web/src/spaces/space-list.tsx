import { useState } from 'react'
import { FormError } from '@/components/form-error'
import type { Space } from '@/lib/api'
import { useAppI18n } from '@/lib/app-i18n'
import { refusalOf } from '@/lib/refusals'
import { DeleteSpace } from './delete-space'
import { MoveSpace } from './move-space'
import { SpaceState } from './space-state'

export function SpaceList({ spaces, onGone }: { spaces: Space[]; onGone: () => void }) {
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0">
      {spaces.map((space) => (
        <SpaceRow key={space.id} space={space} onGone={onGone} />
      ))}
    </ul>
  )
}

function SpaceRow({ space, onGone }: { space: Space; onGone: () => void }) {
  const { spaces: t, refusals } = useAppI18n().messages
  const [error, setError] = useState<Error | null>(null)
  const { name, branch, state, repositories } = space
  const exists = state !== 'failed' && state !== 'lost'
  return (
    <li className="flex flex-col gap-3 rounded-md border border-border px-4 py-3 text-[14px]">
      <div className="grid items-start gap-x-6 gap-y-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_16rem]">
        <div className="flex min-w-0 flex-col gap-1 wrap-anywhere">
          <h2 className="m-0 text-[15px] font-semibold">{name}</h2>
          <span className="text-[13px] text-muted-foreground">
            {repositories.map(({ folder }) => folder).join(', ') || t.noRepository}
          </span>
          {repositories.length > 0 && <span className="font-mono text-[12.5px]">{branch}</span>}
        </div>
        <SpaceState space={space} />
        <div className="flex flex-wrap gap-2 lg:justify-end">
          {exists && <MoveSpace space={space} onError={setError} />}
          <DeleteSpace space={space} onGone={onGone} />
        </div>
      </div>
      <FormError message={error && refusals[refusalOf(error)]} />
    </li>
  )
}
