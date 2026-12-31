import { afterEach, describe, expect, it, vi } from 'vitest'
import { initialLocale } from './locale'

afterEach(() => vi.unstubAllGlobals())

describe('initialLocale', () => {
  it('prefers the stored choice, then the browser, then English', () => {
    expect(initialLocale(['de-DE', 'fr-FR', 'en'])).toBe('fr')
    expect(initialLocale(['de'])).toBe('en')
    vi.stubGlobal('localStorage', { getItem: () => 'fr' })
    expect(initialLocale(['en'])).toBe('fr')
  })
})
