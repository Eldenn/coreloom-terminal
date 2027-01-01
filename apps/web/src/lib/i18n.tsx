'use client'

// Coreloom UI — i18n, cut down to the texts this app's components read (the whole file is 67 kB
// gzipped). Same API as upstream: when a new component needs a group, copy it from there.
import * as React from 'react'

type Text = React.ReactNode

const en = {
  common: {
    close: 'Close',
    cancel: 'Cancel',
    loading: 'Loading',
    noResults: 'No results.',
    menu: 'Menu',
    openMenu: 'Open menu',
  },
  form: {
    invalidFields: (n: number) =>
      n === 1 ? '1 field needs attention.' : `${n} fields need attention.`,
  },
  appShell: {
    search: 'Search or jump to…',
    workspaces: 'Workspaces',
    newWorkspace: 'New workspace',
    logOut: 'Log out',
  },
  breadcrumb: { label: 'Breadcrumb', more: 'More' },
  command: { title: 'Command palette', description: 'Search for a command to run.' },
  commandMenu: {
    trigger: 'Search…',
    placeholder: 'Type a command or search…',
    empty: 'No results found.',
    askAi: (query: string) => `Ask AI: “${query}”`,
    searching: 'Searching…',
    failed: 'The search didn’t work. Try again.',
    found: (count: number) => (count === 1 ? '1 result found' : `${count} results found`),
  },
  sidebar: {
    toggle: 'Toggle sidebar',
    title: 'Sidebar',
    description: 'Displays the mobile sidebar.',
  },
  theme: {
    toLight: 'Switch to light theme',
    toDark: 'Switch to dark theme',
    light: 'Light theme',
    dark: 'Dark theme',
    menu: 'Theme',
    lightOption: 'Light',
    darkOption: 'Dark',
    systemOption: 'System',
    accent: 'Accent colour',
    accents: { cyan: 'Cyan', blue: 'Blue', violet: 'Violet', amber: 'Amber', rose: 'Rose' },
  },
}

type Messages = typeof en
type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends (...args: never[]) => unknown
    ? T[K]
    : T[K] extends object
      ? DeepPartial<T[K]>
      : T[K]
}

const fr: Messages = {
  common: {
    close: 'Fermer',
    cancel: 'Annuler',
    loading: 'Chargement',
    noResults: 'Aucun résultat.',
    menu: 'Menu',
    openMenu: 'Ouvrir le menu',
  },
  form: {
    invalidFields: (n) => (n === 1 ? '1 champ est à corriger.' : `${n} champs sont à corriger.`),
  },
  appShell: {
    search: 'Rechercher ou aller à…',
    workspaces: 'Espaces de travail',
    newWorkspace: 'Nouvel espace de travail',
    logOut: 'Se déconnecter',
  },
  breadcrumb: { label: 'Fil d’Ariane', more: 'Plus' },
  command: { title: 'Palette de commandes', description: 'Rechercher une commande à lancer.' },
  commandMenu: {
    trigger: 'Rechercher…',
    placeholder: 'Tapez une commande ou recherchez…',
    empty: 'Aucun résultat.',
    askAi: (query) => `Demander à l’IA : « ${query} »`,
    searching: 'Recherche en cours…',
    failed: 'La recherche n’a pas fonctionné. Réessayez.',
    found: (count) => (count > 1 ? `${count} résultats trouvés` : `${count} résultat trouvé`),
  },
  sidebar: {
    toggle: 'Afficher ou masquer la barre latérale',
    title: 'Barre latérale',
    description: 'Affiche la barre latérale sur mobile.',
  },
  theme: {
    toLight: 'Passer au thème clair',
    toDark: 'Passer au thème sombre',
    light: 'Thème clair',
    dark: 'Thème sombre',
    menu: 'Thème',
    lightOption: 'Clair',
    darkOption: 'Sombre',
    systemOption: 'Système',
    accent: 'Couleur d’accent',
    accents: { cyan: 'Cyan', blue: 'Bleu', violet: 'Violet', amber: 'Ambre', rose: 'Rose' },
  },
}

const builtIn: Record<string, Messages> = { en, fr }

function merge<T>(base: T, over: DeepPartial<T> | undefined): T {
  if (!over) return base
  const out = { ...base } as Record<string, unknown>
  for (const [k, v] of Object.entries(over)) {
    const b = (base as Record<string, unknown>)[k]
    out[k] =
      v && typeof v === 'object' && !React.isValidElement(v) && b && typeof b === 'object'
        ? merge(b, v)
        : v
  }
  return out as T
}

/** A date-fns locale (`import { fr } from "date-fns/locale"`), passed to Calendar and DatePicker. */
type DateLocale = { code?: string } & object

interface CoreloomI18n {
  locale: string
  messages: Messages
  dateLocale?: DateLocale
  /** Formats a number for the locale (row counts, pages). */
  formatNumber: (n: number) => string
}

const fallback: CoreloomI18n = {
  locale: 'en',
  messages: en,
  formatNumber: (n) => new Intl.NumberFormat('en').format(n),
}
const I18nContext = React.createContext<CoreloomI18n>(fallback)

function CoreloomI18nProvider({
  locale = 'en',
  messages,
  dateLocale,
  children,
}: {
  /** BCP 47 tag: "fr", "fr-CA", "en-GB"… Picks the built-in messages by language (en or fr). */
  locale?: string
  /** A full dictionary for another language, or overrides for single strings. */
  messages?: DeepPartial<Messages>
  dateLocale?: DateLocale
  children: React.ReactNode
}) {
  const value = React.useMemo<CoreloomI18n>(() => {
    const base = builtIn[locale.toLowerCase().split('-')[0]] ?? en
    const nf = new Intl.NumberFormat(locale)
    return {
      locale,
      messages: merge(base, messages),
      dateLocale,
      formatNumber: (n) => nf.format(n),
    }
  }, [locale, messages, dateLocale])
  return <I18nContext value={value}>{children}</I18nContext>
}

/** The current messages, locale and date-fns locale. English when there's no provider. */
function useCoreloomI18n() {
  return React.use(I18nContext)
}

export {
  CoreloomI18nProvider,
  type DateLocale,
  type DeepPartial,
  en,
  fr,
  type Messages,
  useCoreloomI18n,
}
