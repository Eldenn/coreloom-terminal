/** Sends what people type one piece at a time, or keys could arrive in the wrong order. */
export function orderedWriter(send: (data: Uint8Array) => Promise<void>) {
  let waiting: Uint8Array[] = []
  let sending = false
  return async (data: Uint8Array): Promise<void> => {
    waiting.push(data)
    if (sending) return
    sending = true
    try {
      while (waiting.length > 0) {
        const next = Buffer.concat(waiting)
        waiting = []
        await send(next)
      }
    } finally {
      waiting = []
      sending = false
    }
  }
}
