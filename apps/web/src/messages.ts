export type Locale = 'en' | 'fr'

const en = {
  brand: 'Coreloom Terminal',
  tagline: 'Spaces for agents',
  language: 'Language',
  menu: 'Menu',
  goTo: 'Go to',
  /** For someone whose account has neither a name nor an email. */
  nameless: 'My account',
  version: (version: string) => `Version ${version}`,
  signIn: {
    title: 'Sign in',
    description: 'One account opens all your Coreloom apps.',
    submit: 'Continue with your Coreloom account',
    errorTitle: 'You are not signed in',
    errors: {
      cancelled: 'The sign-in was cancelled.',
      expired: 'This sign-in has expired. Try again.',
      failed: 'Coreloom Auth did not answer as expected. Try again.',
    },
  },
  signOutFailed: {
    title: 'You are still signed in',
    description: 'Coreloom Terminal did not answer. Try to sign out again.',
  },
  spaces: {
    title: 'Spaces',
    emptyTitle: 'No spaces yet',
    emptyDescription: 'A space is a small machine of its own, where one agent works.',
  },
  repositories: {
    title: 'Repositories',
    emptyTitle: 'No repositories yet',
    emptyDescription: 'The repositories that your spaces work on will be here.',
  },
  settings: {
    title: 'Settings',
    emptyTitle: 'Nothing to set yet',
    emptyDescription: 'The language and the theme are at the top of the page.',
  },
  unreachable: {
    title: 'Coreloom Terminal does not answer',
    description: 'It may be starting, or stopped. Wait a moment, then try again.',
  },
  broken: {
    title: 'This page could not be shown',
    description: 'Something went wrong in Coreloom Terminal. Try again, or reload the page.',
  },
  retry: 'Try again',
  notFound: {
    title: 'Page not found',
    description: 'This address does not lead anywhere in Coreloom Terminal.',
    back: 'Back to the home page',
  },
}

export type Messages = typeof en

const fr: Messages = {
  brand: 'Coreloom Terminal',
  tagline: 'Espaces d’agents',
  language: 'Langue',
  menu: 'Menu',
  goTo: 'Aller à',
  nameless: 'Mon compte',
  version: (version) => `Version ${version}`,
  signIn: {
    title: 'Se connecter',
    description: 'Un seul compte ouvre toutes vos applications Coreloom.',
    submit: 'Continuer avec votre compte Coreloom',
    errorTitle: 'La connexion n’a pas abouti',
    errors: {
      cancelled: 'La connexion a été annulée.',
      expired: 'Cette connexion a expiré. Réessayez.',
      failed: 'Coreloom Auth n’a pas répondu comme prévu. Réessayez.',
    },
  },
  signOutFailed: {
    title: 'La déconnexion n’a pas abouti',
    description: 'Coreloom Terminal n’a pas répondu. Essayez encore de vous déconnecter.',
  },
  spaces: {
    title: 'Espaces',
    emptyTitle: 'Aucun espace pour l’instant',
    emptyDescription: 'Un espace est une petite machine à part, où travaille un agent.',
  },
  repositories: {
    title: 'Dépôts',
    emptyTitle: 'Aucun dépôt pour l’instant',
    emptyDescription: 'Les dépôts sur lesquels travaillent vos espaces seront ici.',
  },
  settings: {
    title: 'Réglages',
    emptyTitle: 'Rien à régler pour l’instant',
    emptyDescription: 'La langue et le thème se choisissent en haut de la page.',
  },
  unreachable: {
    title: 'Coreloom Terminal ne répond pas',
    description: 'Il démarre peut-être, ou il est arrêté. Attendez un instant, puis réessayez.',
  },
  broken: {
    title: 'Cette page n’a pas pu s’afficher',
    description: 'Quelque chose a échoué dans Coreloom Terminal. Réessayez, ou rechargez la page.',
  },
  retry: 'Réessayer',
  notFound: {
    title: 'Page introuvable',
    description: 'Cette adresse ne mène nulle part dans Coreloom Terminal.',
    back: 'Revenir à l’accueil',
  },
}

export const MESSAGES: Record<Locale, Messages> = { en, fr }
