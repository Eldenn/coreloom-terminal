import { E2bPlace, keepSpacesRunning, STAYS_FOR, settingsFrom } from '@coreloom-terminal/spaces'
import { createTrial } from './server.ts'

const PORT = Number(process.env.PORT ?? 4400)

try {
  const place = new E2bPlace(settingsFrom(process.env))
  console.log(
    'Looking for the image of the spaces. The first time, building it takes a few minutes.',
  )
  await place.prepare(console.log)
  keepSpacesRunning(place, { every: STAYS_FOR / 3, onError: console.error })
  // Whoever reaches this page gets a terminal: only this machine may.
  createTrial(place).listen(PORT, '127.0.0.1', () => {
    console.log(`Coreloom Terminal, the trial: http://localhost:${PORT}`)
  })
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
