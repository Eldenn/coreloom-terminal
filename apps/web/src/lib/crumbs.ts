import { useRouterState } from '@tanstack/react-router'
import { useAppI18n } from '@/lib/app-i18n'

/** The names of the pages that lead to this one, itself included. */
export function useCrumbs(): { label: string; href: string }[] {
  const { messages } = useAppI18n()
  return useRouterState({
    select: ({ matches }) =>
      matches.flatMap(({ staticData, pathname }) => {
        const label = staticData.crumb?.(messages)
        return label === undefined ? [] : [{ label, href: pathname }]
      }),
  })
}
