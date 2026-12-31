import { describe, expect, it } from 'vitest'
import { pathWithin, readLanding } from './landing'

const ORIGIN = 'http://terminal.coreloom.localhost'

describe('pathWithin', () => {
  it('keeps the paths of Terminal, and nothing else', () => {
    expect(pathWithin(ORIGIN, '/spaces/7?tab=list#top')).toBe('/spaces/7?tab=list#top')
    for (const path of [
      '/login?redirect=/login',
      '//evil.test',
      'https://evil.test/a',
      '/\\evil.test',
      'javascript:alert(1)',
    ]) {
      expect(pathWithin(ORIGIN, path)).toBe('/')
    }
  })
})

describe('readLanding', () => {
  it('takes the reason of a failure out of the address', () => {
    expect(readLanding(ORIGIN, '/spaces?new=true&auth_error=cancelled')).toEqual({
      redirect: '/spaces?new=true',
      auth_error: 'cancelled',
    })
    expect(readLanding(ORIGIN, '/spaces')).toEqual({ redirect: '/spaces' })
  })
})
