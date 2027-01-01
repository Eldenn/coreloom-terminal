import { createHash } from 'node:crypto'
import { TMUX_CONFIG } from './session.ts'

const NODE = {
  version: '26.3.0',
  // From https://nodejs.org/dist/v26.3.0/SHASUMS256.txt, for linux-x64.tar.xz.
  sha256: '0ce210831380ab75a5fec0d3fb6b5af0958898016b2cae51cc2fa11057d2f77e',
}
const PNPM = '11.5.2'
const CLAUDE_CODE = '2.1.346'
const MISE = {
  version: '2026.12.22',
  // From the SHASUMS256.txt of its release, for linux-x64.tar.xz.
  sha256: '443448533363a0783760ff5996b0ab4dfc72eab43d7557538340fc25a9baa80c',
}
const POSTGRES = {
  major: 17,
  version: '17.12-1.pgdg12+1',
  // Of the public certificate that signs its packages.
  sha256: '0144068502a1eddd2a0280ede10ef607d1ec592ce819940991203941564e8e76',
}
/** The one of the Coreloom repositories: each version of Playwright wants its own Chromium. */
export const PLAYWRIGHT = '1.63.0'
/** Debian as it was that day, so that the same packages are installed whenever the image is built. */
const DEBIAN = '20261230T000000Z'

export const HOME = '/home/user'
export const WORK_FOLDER = `${HOME}/work`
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
  // Nobody is there to answer the questions of a package.
  'export DEBIAN_FRONTEND=noninteractive',
  // The base has a Node of its own: two npm in the same folder break each other.
  `curl -fsSL -o /tmp/node.tar.xz https://nodejs.org/dist/v${NODE.version}/node-v${NODE.version}-linux-x64.tar.xz`,
  `echo "${NODE.sha256}  /tmp/node.tar.xz" | sha256sum -c -`,
  'mkdir -p /opt/node && tar -xJf /tmp/node.tar.xz -C /opt/node --strip-components=1 --no-same-owner && rm /tmp/node.tar.xz',
  `/opt/node/bin/npm install --global --prefix /opt/node pnpm@${PNPM} @anthropic-ai/claude-code@${CLAUDE_CODE}`,
  'for bin in node npm npx pnpm claude; do ln -sf /opt/node/bin/$bin /usr/local/bin/$bin; done',
  `cp /etc/apt/sources.list.d/debian.sources /root/ && sed -i -E 's#^URIs: http://deb.debian.org/(.*)$#URIs: https://snapshot.debian.org/archive/\\1/${DEBIAN}#' /etc/apt/sources.list.d/debian.sources`,
  // An old list of packages is what is wanted here.
  `echo 'Acquire::Check-Valid-Until "false";' > /etc/apt/apt.conf.d/99snapshot`,
  // Without it, installing PostgreSQL starts a server in every space.
  `mkdir -p /etc/postgresql-common && echo 'create_main_cluster = false' > /etc/postgresql-common/createcluster.conf`,
  'curl -fsSL -o /usr/share/keyrings/postgresql.asc https://www.postgresql.org/media/keys/ACCC4CF8.asc',
  `echo "${POSTGRES.sha256}  /usr/share/keyrings/postgresql.asc" | sha256sum -c -`,
  `echo 'deb [signed-by=/usr/share/keyrings/postgresql.asc] https://apt.postgresql.org/pub/repos/apt bookworm-pgdg main' > /etc/apt/sources.list.d/postgresql.list`,
  // Python and a C compiler come with the base.
  `apt-get update && apt-get install -y --no-install-recommends tmux ripgrep jq less shellcheck postgresql-${POSTGRES.major}=${POSTGRES.version}`,
  `for bin in initdb pg_ctl postgres; do ln -s /usr/lib/postgresql/${POSTGRES.major}/bin/$bin /usr/local/bin/$bin; done`,
  `npx --yes playwright@${PLAYWRIGHT} install-deps chromium`,
  // The spaces install from Debian as it is today.
  'mv /root/debian.sources /etc/apt/sources.list.d/ && rm -rf /etc/apt/apt.conf.d/99snapshot /var/lib/apt/lists/* /root/.npm',
  `curl -fsSL -o /tmp/mise.tar.xz https://github.com/jdx/mise/releases/download/v${MISE.version}/mise-v${MISE.version}-linux-x64.tar.xz`,
  `echo "${MISE.sha256}  /tmp/mise.tar.xz" | sha256sum -c -`,
  'tar -xJf /tmp/mise.tar.xz -C /usr/local --strip-components=1 --no-same-owner mise/bin/mise && rm /tmp/mise.tar.xz',
  `printf '%s\\n' ${lines(TMUX_CONFIG)} > /etc/tmux.conf`,
  // The version is chosen here, so that every space has the same one.
  `mkdir -p /etc/claude-code && printf '%s' '{"env":{"DISABLE_AUTOUPDATER":"1"}}' > /etc/claude-code/managed-settings.json`,
  'node --version && pnpm --version && claude --version && tmux -V && python3 --version && gcc --version && mise --version && postgres --version',
]
export const USER_COMMANDS = [
  `mkdir -p ${WORK_FOLDER}`,
  'git config --global init.defaultBranch main',
  `npx --yes playwright@${PLAYWRIGHT} install chromium`,
]

const fingerprint = createHash('sha256')
  .update(JSON.stringify([BASE, RESOURCES, ROOT_COMMANDS, USER_COMMANDS]))
  .digest('hex')
  .slice(0, 12)

/** Changes with what it is made of: a new version of Terminal builds its own. */
export const TEMPLATE_NAME = `coreloom-terminal-${fingerprint}`
