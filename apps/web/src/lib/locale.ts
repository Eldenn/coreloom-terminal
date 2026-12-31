import type { Locale } from '@/messages'

const STORAGE_KEY = 'locale'

/** The language of the interface a tag asks for, such as `fr-CA`. */
export function supported(tag: string | null | undefined): Locale | undefined {
  const language = tag?.toLowerCase().split('-')[0]
  return language === 'en' || language === 'fr' ? language : undefined
}

function storedLocale(): Locale | undefined {
  try {
    return supported(localStorage.getItem(STORAGE_KEY))
  } catch {
    // Storage can be blocked: the choice then lasts as long as the page.
    return undefined
  }
}

export function storeLocale(locale: Locale): void {
  try {
    localStorage.setItem(STORAGE_KEY, locale)
  } catch {
    // Same as above.
  }
}

/** The person's own choice, then the browser's. */
export function initialLocale(browser: readonly string[]): Locale {
  const candidates = [storedLocale(), ...browser.map(supported)]
  return candidates.find((locale) => locale !== undefined) ?? 'en'
}
