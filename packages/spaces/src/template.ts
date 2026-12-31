import { createHash } from 'node:crypto'
import { TMUX_CONFIG } from './session.ts'

const NODE = {
  version: '26.3.0',
  // From https://nodejs.org/dist/v26.3.0/SHASUMS256.txt, for linux-x64.tar.xz.
  sha256: '0ce210831380ab75a5fec0d3fb6b5af0958898016b2cae51cc2fa11057d2f77e',
}
const PNPM = '11.5.2'
const CLAUDE_CODE = '2.1.346'

export const WORK_FOLDER = '/home/user/work'
export const RESOURCES = {
  cpuCount: 2,
  memoryMB: 4096,
  // The E2B of today ignores it, and follows the `disk_mb` of its own database: see the README.
  minFreeDiskMb: 20_480,
}
/** The image of E2B: Debian, with git. Not its `base` template, whose disk can no longer grow. */
export const BASE =
  'e2bdev/base@sha256:1074dc60ad2c527804858062a7e068a18349f2d3ca6bc1fca61944806c2f45a0'

const lines = (values: readonly string[]) => values.map((value) => `'${value}'`).join(' ')

/** Built on the machine of each person: Terminal never hands out Claude Code itself. */
export const ROOT_COMMANDS = [
  // The base has a Node of its own: two npm in the same folder break each other.
  `curl -fsSL -o /tmp/node.tar.xz https://nodejs.org/dist/v${NODE.version}/node-v${NODE.version}-linux-x64.tar.xz`,
  `echo "${NODE.sha256}  /tmp/node.tar.xz" | sha256sum -c -`,
  'mkdir -p /opt/node && tar -xJf /tmp/node.tar.xz -C /opt/node --strip-components=1 --no-same-owner && rm /tmp/node.tar.xz',
  `/opt/node/bin/npm install --global --prefix /opt/node pnpm@${PNPM} @anthropic-ai/claude-code@${CLAUDE_CODE}`,
  'for bin in node npm npx pnpm claude; do ln -sf /opt/node/bin/$bin /usr/local/bin/$bin; done',
  'apt-get update && apt-get install -y --no-install-recommends tmux ripgrep jq less && rm -rf /var/lib/apt/lists/*',
  `printf '%s\\n' ${lines(TMUX_CONFIG)} > /etc/tmux.conf`,
  // The version is chosen here, so that every space has the same one.
  `mkdir -p /etc/claude-code && printf '%s' '{"env":{"DISABLE_AUTOUPDATER":"1"}}' > /etc/claude-code/managed-settings.json`,
  'node --version && pnpm --version && claude --version && tmux -V',
]
export const USER_COMMANDS = [
  `mkdir -p ${WORK_FOLDER}`,
  'git config --global init.defaultBranch main',
]

const fingerprint = createHash('sha256')
  .update(JSON.stringify([BASE, RESOURCES, ROOT_COMMANDS, USER_COMMANDS]))
  .digest('hex')
  .slice(0, 12)

/** Changes with what it is made of: a new version of Terminal builds its own. */
export const TEMPLATE_NAME = `coreloom-terminal-${fingerprint}`
