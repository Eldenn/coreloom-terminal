const en = {
  spaces: 'Spaces',
  terminal: 'Terminal',
  name: 'New space',
  create: 'Create',
  pause: (name: string) => `Pause ${name}`,
  remove: (name: string) => `Delete ${name}`,
  confirm: (name: string) => `Delete ${name} and all its files?`,
  paused: 'paused',
  pick: 'Pick a space, or create one.',
  starting: 'Starting the space…',
  opening: 'Opening the terminal…',
  connected: '',
  reconnecting: 'Connection lost. Getting it back…',
  closed: 'The terminal is closed. Pick the space to open it again.',
  failed: 'The space does not answer. Is E2B running?',
  error: 'That did not work. Is E2B running?',
}
const fr: typeof en = {
  spaces: 'Espaces',
  terminal: 'Terminal',
  name: 'Nouvel espace',
  create: 'Créer',
  pause: (name) => `Mettre ${name} en pause`,
  remove: (name) => `Supprimer ${name}`,
  confirm: (name) => `Supprimer ${name} et tous ses fichiers ?`,
  paused: 'en pause',
  pick: 'Choisissez un espace, ou créez-en un.',
  starting: 'Démarrage de l’espace…',
  opening: 'Ouverture du terminal…',
  connected: '',
  reconnecting: 'Connexion perdue. Nouvel essai…',
  closed: 'Le terminal est fermé. Choisissez l’espace pour le rouvrir.',
  failed: 'L’espace ne répond pas. E2B est-il lancé ?',
  error: 'Cela n’a pas fonctionné. E2B est-il lancé ?',
}

export const language = navigator.language.startsWith('fr') ? 'fr' : 'en'
export const texts = { en, fr }[language]
