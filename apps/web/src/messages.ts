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
    emptyDescription: 'Add the ones that your spaces will work on, on GitHub or on any GitLab.',
    add: 'Add a repository',
    addDescription: 'Your spaces will clone it, and push to it with a token of its own.',
    addSubmit: 'Add the repository',
    address: 'Address',
    addressHint: 'Such as https://github.com/ada/site. A GitLab hosted elsewhere works too.',
    addressWrong:
      'Write the whole address of a repository, with https:// at the start and nothing after its name.',
    token: 'Token',
    tokenHint: 'Kept encrypted and never shown again. The agents of your spaces can read it.',
    tokenWrong: 'Paste the token, without any space in it.',
    checking: 'Checking the token…',
    mainBranch: (branch: string) => `Main branch: ${branch}`,
    noBranch: 'No main branch: it is empty',
    tokenChecked: (day: string) => `Token checked on ${day}`,
    replace: 'Replace the token',
    replaceOf: (name: string) => `Replace the token of ${name}`,
    replaceDescription: (name: string) =>
      `The new token of ${name} is checked first. Until then, the current one stays.`,
    delete: 'Delete',
    deleteOf: (name: string) => `Delete ${name}`,
    deleteTitle: (name: string) => `Delete ${name}?`,
    deleteDescription: (platform: string) =>
      `Coreloom Terminal forgets this repository and its token. Nothing changes on ${platform}: the repository stays as it is, and the token works until you revoke it there.`,
    help: {
      tokenTitle: '1. Create a token for this repository only',
      protectionTitle: '2. Protect the main branch',
      protectionWhy:
        'The agent has this token and can push with it. Once the main branch is protected, its work goes through a pull request.',
      github: {
        tokenLink: 'Create the token on GitHub',
        tokenHint:
          'The rights are already chosen. Under “Repository access”, choose “Only select repositories”, then this one.',
        protectionLink: 'Protect the branch on GitHub',
        protectionHint:
          'Ask for a pull request before merging, and do not allow bypassing the rule: the token has your rights.',
      },
      gitlab: {
        tokenLink: 'Create the token on GitLab',
        tokenHint: 'Choose the role Developer and the scope write_repository.',
        personalHint:
          'On GitLab.com, this page needs Premium. Without it, a personal token with write_repository works, but it opens all your projects.',
        personalLink: 'Create a personal token',
        protectionLink: 'Protect the branch on GitLab',
        protectionHint: 'Under “Protected branches”, let nobody push to the main branch.',
      },
    },
  },
  refusals: {
    signed_out: 'You are signed out. Reload the page to sign in, then start again.',
    not_found: 'This repository is no longer in your list. Close this window, then add it again.',
    repository_known:
      'This repository is already in your list. To change its token, close this window and replace it there.',
    repository_missing:
      'The platform does not find this repository with this token. Check the address, and that the token was given access to this repository.',
    not_git:
      'This address does not answer as a Git repository. Copy the one of the page of the repository.',
    token_refused:
      'The platform refused this token: it may be incomplete, expired or revoked. Copy it again, or create another one.',
    token_forbidden:
      'This token cannot push to this repository. Give it the right to write there, or create another one, then try again.',
    platform_unreachable:
      'The platform did not answer. Check the address and that the platform is running, then try again.',
    platform_busy: 'The platform received too many requests. Wait a few minutes, then try again.',
    unknown: 'Coreloom Terminal did not answer as expected. Wait a moment, then try again.',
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
  cancel: 'Cancel',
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
    emptyDescription:
      'Ajoutez ceux sur lesquels vos espaces travailleront, sur GitHub ou sur n’importe quel GitLab.',
    add: 'Ajouter un dépôt',
    addDescription: 'Vos espaces le cloneront, et y pousseront avec un jeton qui lui est propre.',
    addSubmit: 'Ajouter le dépôt',
    address: 'Adresse',
    addressHint:
      'Par exemple https://github.com/ada/site. Un GitLab hébergé ailleurs convient aussi.',
    addressWrong:
      'Écrivez l’adresse entière d’un dépôt, avec https:// au début et rien après son nom.',
    token: 'Jeton',
    tokenHint: 'Gardé chiffré et jamais réaffiché. Les agents de vos espaces peuvent le lire.',
    tokenWrong: 'Collez le jeton, sans aucun espace.',
    checking: 'Vérification du jeton…',
    mainBranch: (branch) => `Branche principale : ${branch}`,
    noBranch: 'Pas de branche principale : il est vide',
    tokenChecked: (day) => `Jeton vérifié le ${day}`,
    replace: 'Remplacer le jeton',
    replaceOf: (name) => `Remplacer le jeton de ${name}`,
    replaceDescription: (name) =>
      `Le nouveau jeton de ${name} est d’abord vérifié. En attendant, l’actuel reste en place.`,
    delete: 'Supprimer',
    deleteOf: (name) => `Supprimer ${name}`,
    deleteTitle: (name) => `Supprimer ${name} ?`,
    deleteDescription: (platform) =>
      `Coreloom Terminal oublie ce dépôt et son jeton. Rien ne change sur ${platform} : le dépôt reste tel quel, et le jeton fonctionne tant que vous ne l’y révoquez pas.`,
    help: {
      tokenTitle: '1. Créez un jeton pour ce seul dépôt',
      protectionTitle: '2. Protégez la branche principale',
      protectionWhy:
        'L’agent a ce jeton et peut pousser avec. Une fois la branche principale protégée, son travail passe par une pull request.',
      github: {
        tokenLink: 'Créer le jeton sur GitHub',
        tokenHint:
          'Les droits sont déjà choisis. Sous « Repository access », choisissez « Only select repositories », puis ce dépôt.',
        protectionLink: 'Protéger la branche sur GitHub',
        protectionHint:
          'Exigez une pull request avant de fusionner, et n’autorisez personne à contourner la règle : le jeton a vos droits.',
      },
      gitlab: {
        tokenLink: 'Créer le jeton sur GitLab',
        tokenHint: 'Choisissez le rôle Developer et la portée write_repository.',
        personalHint:
          'Sur GitLab.com, cette page demande Premium. Sans lui, un jeton personnel avec write_repository fonctionne, mais il ouvre tous vos projets.',
        personalLink: 'Créer un jeton personnel',
        protectionLink: 'Protéger la branche sur GitLab',
        protectionHint:
          'Sous « Branches protégées », ne laissez personne pousser sur la branche principale.',
      },
    },
  },
  refusals: {
    signed_out: 'Vous êtes déconnecté. Rechargez la page pour vous connecter, puis recommencez.',
    not_found: 'Ce dépôt n’est plus dans votre liste. Fermez cette fenêtre, puis ajoutez-le.',
    repository_known:
      'Ce dépôt est déjà dans votre liste. Pour changer son jeton, fermez cette fenêtre et remplacez-le là-bas.',
    repository_missing:
      'La plateforme ne trouve pas ce dépôt avec ce jeton. Vérifiez l’adresse, et que le jeton donne accès à ce dépôt.',
    not_git: 'Cette adresse ne répond pas comme un dépôt Git. Copiez celle de la page du dépôt.',
    token_refused:
      'La plateforme a refusé ce jeton : il est peut-être incomplet, expiré ou révoqué. Copiez-le de nouveau, ou créez-en un autre.',
    token_forbidden:
      'Ce jeton ne peut pas pousser dans ce dépôt. Donnez-lui le droit d’y écrire, ou créez-en un autre, puis réessayez.',
    platform_unreachable:
      'La plateforme n’a pas répondu. Vérifiez l’adresse et que la plateforme fonctionne, puis réessayez.',
    platform_busy:
      'La plateforme a reçu trop de demandes. Attendez quelques minutes, puis réessayez.',
    unknown: 'Coreloom Terminal n’a pas répondu comme prévu. Attendez un instant, puis réessayez.',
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
  cancel: 'Annuler',
  notFound: {
    title: 'Page introuvable',
    description: 'Cette adresse ne mène nulle part dans Coreloom Terminal.',
    back: 'Revenir à l’accueil',
  },
}

export const MESSAGES: Record<Locale, Messages> = { en, fr }
