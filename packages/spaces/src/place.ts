export type SpaceState = 'running' | 'paused'

/** Where one agent works: a small machine of its own. `tag`: what it was created with. */
export type Space = { id: string; name: string; state: SpaceState; createdAt: Date; tag?: string }

export type Size = { columns: number; rows: number }

/**
 * One terminal of a space, by its name. Starts `program` the first time, then a shell follows it.
 * Without a program, it is a shell.
 */
export type Terminal = { name: string; program?: string }

/** One screen on a terminal of a space. Several can look at the same one. */
export type Attachment = {
  write(data: Uint8Array): void
  resize(size: Size): Promise<void>
  /** Stops looking. What runs in the terminal goes on. */
  detach(): Promise<void>
}

export type Watcher = Size & {
  onData(data: Uint8Array): void
  /** `closed`: the terminal itself ended. `lost`: only the connection did, so attach again. */
  onEnd(reason: 'closed' | 'lost'): void
}

/** What makes the spaces. E2B is the first one: nothing else in Terminal knows about it. */
export interface Place {
  /** Makes ready what the spaces start from. Long the first time, nothing to do afterwards. */
  prepare(onLog: (line: string) => void): Promise<void>
  list(): Promise<Space[]>
  /** With a `tag` of its own, a space is found in `list` even when this answer is lost. */
  create(name: string, options?: { tag?: string }): Promise<Space>
  /** Never wakes a space up: it is `SpaceAsleep` when it is paused. */
  attach(id: string, terminal: Terminal, watcher: Watcher): Promise<Attachment>
  /** Puts off the moment when the place pauses the space by itself. */
  keepRunning(id: string): Promise<void>
  /** Frees its memory. Its files and what runs in it come back with `wake`. */
  pause(id: string): Promise<void>
  /** Brings back a paused space. Nothing to do when it runs. */
  wake(id: string): Promise<void>
  /**
   * Runs a command of `sh` in the space, awake, from the folder of the work, and returns what it
   * wrote. Never give it a secret: the place may keep the commands in its logs. One that writes too
   * much is stopped, and fails.
   */
  run(id: string, command: string, options: { timeout: number }): Promise<string>
  /** Writes a file from the home folder of the space. The way in for a secret: not kept in the logs. */
  writeFile(id: string, path: string, content: string): Promise<void>
  /** Erases the space with its files. */
  remove(id: string): Promise<void>
}

/** The space is not there: removed, or never made by Terminal. */
export class UnknownSpace extends Error {
  constructor(id: string, options?: ErrorOptions) {
    super(`there is no space "${id}"`, options)
    this.name = 'UnknownSpace'
  }
}

/** The space is paused, and what was asked needs it awake. */
export class SpaceAsleep extends Error {
  constructor(id: string) {
    super(`the space "${id}" is paused`)
    this.name = 'SpaceAsleep'
  }
}

export type PlaceTrouble = 'unreachable' | 'key-refused' | 'no-memory'

/** The place itself cannot answer: nothing is wrong with the space. */
export class PlaceError extends Error {
  readonly trouble: PlaceTrouble

  constructor(trouble: PlaceTrouble, options?: ErrorOptions) {
    super(`the place of the spaces cannot answer: ${trouble}`, options)
    this.name = 'PlaceError'
    this.trouble = trouble
  }
}

export class CommandFailed extends Error {
  readonly #output: string

  constructor(output: string, options?: ErrorOptions) {
    super('a command failed in the space', options)
    this.name = 'CommandFailed'
    this.#output = output
  }

  /** What it wrote about its failure. Not a field: a logger copies those, and it may hold anything. */
  get output(): string {
    return this.#output
  }
}
