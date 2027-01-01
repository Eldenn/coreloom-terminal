// The terminals of a space live in tmux, inside it: they go on when nobody looks, and draw the whole
// screen again for whoever comes back.
import type { Terminal } from './place.ts'

/** What is safe in a command, and means nothing to tmux. */
const NAME = /^[a-z\d-]+$/

export const TMUX_CONFIG = [
  // The page around it already says where one is.
  'set -g status off',
  'set -g mouse on',
  'set -g history-limit 50000',
  'set -g default-terminal tmux-256color',
  'set -ga terminal-overrides ",xterm-256color:RGB"',
  // Without it, Escape waits half a second: it is how one interrupts Claude Code.
  'set -g escape-time 10',
  'set -g focus-events on',
  'set -g extended-keys on',
  // The size of the screen used last: a phone left open does not shrink the others.
  'set -g window-size latest',
]

/** Shows the terminal, and starts it the first time. */
export function attachCommand({ name, program }: Terminal, folder: string): string {
  const start = program === undefined ? 'exec bash -l' : `${program}; exec bash -l`
  return `exec tmux new-session -A -s ${checked(name)} -c ${folder} '${start}'`
}

/** Ends the terminal with what runs in it. Nothing to do when it is over already. */
export function endCommand(name: string): string {
  // `=`: tmux would also take a name that only starts the same.
  const target = `-t '=${checked(name)}'`
  return `! tmux has-session ${target} 2>/dev/null || tmux kill-session ${target}`
}

function checked(name: string): string {
  if (!NAME.test(name)) throw new Error(`"${name}" cannot name a terminal`)
  return name
}
