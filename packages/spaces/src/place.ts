export type SpaceState = 'running' | 'paused'

/** Where one agent works: a small machine of its own. */
export type Space = { id: string; name: string; state: SpaceState; createdAt: Date }

export type Size = { columns: number; rows: number }

/** One screen on the terminal of a space. Several can look at the same one. */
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
  create(name: string): Promise<Space>
  /** Wakes the space up if it is paused. */
  attach(id: string, watcher: Watcher): Promise<Attachment>
  /** Puts off the moment when the place pauses the space by itself. */
  keepRunning(id: string): Promise<void>
  /** Frees its memory. Its files and what runs in it come back with the next `attach`. */
  pause(id: string): Promise<void>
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
