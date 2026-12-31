import { createContext, type ReactNode, use, useLayoutEffect, useState } from 'react'
import { CoreloomI18nProvider } from '@/lib/i18n'
import { initialLocale, storeLocale } from '@/lib/locale'
import { type Locale, MESSAGES, type Messages } from '@/messages'

type AppI18n = { locale: Locale; messages: Messages; setLocale: (locale: Locale) => void }

const AppI18nContext = createContext<AppI18n>({
  locale: 'en',
  messages: MESSAGES.en,
  setLocale: () => {},
})

/** Gives the page's language to its texts and to the document. */
export function AppI18nProvider({ children }: { children: ReactNode }) {
  const [locale, setCurrent] = useState(() => initialLocale(navigator.languages))

  useLayoutEffect(() => {
    document.documentElement.lang = locale
  }, [locale])

  const setLocale = (next: Locale) => {
    storeLocale(next)
    setCurrent(next)
  }

  return (
    <AppI18nContext value={{ locale, messages: MESSAGES[locale], setLocale }}>
      <CoreloomI18nProvider locale={locale}>{children}</CoreloomI18nProvider>
    </AppI18nContext>
  )
}

export function useAppI18n(): AppI18n {
  return use(AppI18nContext)
}
