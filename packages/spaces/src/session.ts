// The terminal of an agent lives in tmux, inside its space: it goes on when nobody looks, and draws
// the whole screen again for whoever comes back.
export const SESSION = 'agent'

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

/** Shows the terminal, and starts it with `program` the first time. A shell follows the program. */
export function attachCommand(program: string, folder: string): string {
  return `exec tmux new-session -A -s ${SESSION} -c ${folder} '${program}; exec bash -l'`
}
