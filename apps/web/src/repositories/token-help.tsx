import type { ReactNode } from 'react'
import { useAppI18n } from '@/lib/app-i18n'
import { helpPages } from './addresses'
import { ExternalLink } from './external-link'

/** What to do on the platform before pasting a token, for an address that `readAddress` gave. */
export function TokenHelp({ address }: { address: string }) {
  const { help: t } = useAppI18n().messages.repositories
  const pages = helpPages(address)
  return (
    <ol className="m-0 flex list-none flex-col gap-3 rounded-md border border-border-subtle bg-inset p-3.5 text-[13px] leading-normal">
      <Step title={t.tokenTitle}>
        <ExternalLink href={pages.token}>{t[pages.platform].tokenLink}</ExternalLink>
        <p className="m-0">{t[pages.platform].tokenHint}</p>
        {pages.platform === 'gitlab' && (
          <p className="m-0">
            {t.gitlab.personalHint}{' '}
            <ExternalLink href={pages.personalToken}>{t.gitlab.personalLink}</ExternalLink>
          </p>
        )}
      </Step>
      <Step title={t.protectionTitle}>
        <p className="m-0">{t.protectionWhy}</p>
        <ExternalLink href={pages.protection}>{t[pages.platform].protectionLink}</ExternalLink>
        <p className="m-0">{t[pages.platform].protectionHint}</p>
      </Step>
    </ol>
  )
}

function Step({ title, children }: { title: string; children: ReactNode }) {
  return (
    <li className="flex flex-col items-start gap-1">
      <strong className="font-semibold text-foreground">{title}</strong>
      {children}
    </li>
  )
}
