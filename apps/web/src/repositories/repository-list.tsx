import type { Repository } from '@/lib/api'
import { useAppI18n } from '@/lib/app-i18n'
import { PLATFORM_NAMES, shortAddress } from './addresses'
import { DeleteRepository } from './delete-repository'
import { ExternalLink } from './external-link'
import { ReplaceToken } from './replace-token'

export function RepositoryList({
  repositories,
  onGone,
}: {
  repositories: Repository[]
  onGone: () => void
}) {
  const { locale, messages } = useAppI18n()
  const { repositories: t } = messages
  const day = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' })
  return (
    <ul className="m-0 flex list-none flex-col gap-2 p-0">
      {repositories.map((repository) => (
        <li
          key={repository.id}
          className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-md border border-border px-4 py-3 text-[14px]"
        >
          <div className="flex min-w-0 flex-col gap-1">
            <ExternalLink href={repository.address}>
              {shortAddress(repository.address)}
            </ExternalLink>
            <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-[13px] text-muted-foreground">
              <span>{PLATFORM_NAMES[repository.platform]}</span>
              <span className="wrap-anywhere">
                {repository.mainBranch === null ? t.noBranch : t.mainBranch(repository.mainBranch)}
              </span>
              <span>{t.tokenChecked(day.format(new Date(repository.tokenCheckedAt)))}</span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <ReplaceToken repository={repository} onGone={onGone} />
            <DeleteRepository repository={repository} onGone={onGone} />
          </div>
        </li>
      ))}
    </ul>
  )
}
