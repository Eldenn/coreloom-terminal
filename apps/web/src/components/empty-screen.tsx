import { PageHeader } from '@/components/app-shell'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { useAppI18n } from '@/lib/app-i18n'
import { SCREENS } from '@/lib/screens'

/** A main screen that has nothing to show yet. */
export function EmptyScreen({ name }: { name: (typeof SCREENS)[number]['name'] }) {
  const t = useAppI18n().messages[name]
  const Icon = SCREENS.find((screen) => screen.name === name)?.icon
  return (
    <>
      <PageHeader title={t.title} />
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">{Icon && <Icon aria-hidden="true" />}</EmptyMedia>
          <EmptyTitle>
            <h2>{t.emptyTitle}</h2>
          </EmptyTitle>
          <EmptyDescription>{t.emptyDescription}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    </>
  )
}
