const STORAGE_KEY = 'theme'
const prefersLight = window.matchMedia('(prefers-color-scheme: light)')

/** What the person chose in the menu of Coreloom UI, which keeps it there. */
function preference(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? 'system'
  } catch {
    return 'system'
  }
}

function apply() {
  const chosen = preference()
  const light = chosen === 'system' ? prefersLight.matches : chosen === 'light'
  if (light) document.documentElement.dataset.theme = 'light'
  else delete document.documentElement.dataset.theme
}

/** Before the first render, then each time the machine changes: the menu may not be on screen. */
export function followTheme() {
  try {
    // Without a choice, the menu would show the theme of the moment, not that it follows.
    if (localStorage.getItem(STORAGE_KEY) === null) localStorage.setItem(STORAGE_KEY, 'system')
  } catch {
    // Storage can be blocked: the theme then follows the machine.
  }
  apply()
  prefersLight.addEventListener('change', apply)
}
