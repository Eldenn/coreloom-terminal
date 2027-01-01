import { describe, expect, it } from 'vitest'
import { helpPages, readAddress, shortAddress } from './addresses'

describe('readAddress', () => {
  it('writes an address in one way only, as the API does', () => {
    for (const address of [
      'https://github.com/ada/site',
      ' https://GitHub.com/ada/site.git ',
      'https://github.com/ada/site.git/',
      'https://github.com:443/ada/site/',
    ]) {
      expect(readAddress(address)).toBe('https://github.com/ada/site')
    }
    expect(readAddress('https://git.example.com:8443/team/tools/app')).toBe(
      'https://git.example.com:8443/team/tools/app',
    )
  })

  it('refuses what the API refuses', () => {
    for (const address of [
      '',
      'gitlab.example.com/team/app',
      'http://gitlab.example.com/team/app',
      'http://localhost/team/app',
      'javascript:alert(1)//a/b',
      'ssh://git@github.com/team/app',
      'https://github.com/team',
      'https://ada:secret@github.com/team/app',
      'https://github.com/team/app?a=1',
      'https://github.com/team/app#readme',
      'https://github.com/team/../app',
      'https://github.com/team/%2e%2e/app',
      'https://999.999.999.999/team/app',
      'https://github.com:99999/team/app',
      `https://github.com/team/${'a'.repeat(500)}`,
    ]) {
      expect(readAddress(address), address).toBeNull()
    }
  })
})

describe('helpPages', () => {
  it('opens GitHub with the owner and the rights already chosen', () => {
    const { platform, token, protection } = helpPages('https://github.com/ada/site')
    const { origin, pathname, searchParams } = new URL(token)
    expect(platform).toBe('github')
    expect(origin + pathname).toBe('https://github.com/settings/personal-access-tokens/new')
    expect(Object.fromEntries(searchParams)).toEqual({
      name: 'Coreloom Terminal',
      target_name: 'ada',
      contents: 'write',
      pull_requests: 'write',
    })
    expect(protection).toBe('https://github.com/ada/site/settings/branches')
  })

  it('opens the GitLab that holds the project', () => {
    expect(helpPages('https://git.example.com:8443/team/tools/app')).toEqual({
      platform: 'gitlab',
      token: 'https://git.example.com:8443/team/tools/app/-/settings/access_tokens',
      personalToken:
        'https://git.example.com:8443/-/user_settings/personal_access_tokens?name=Coreloom+Terminal&scopes=write_repository',
      protection: 'https://git.example.com:8443/team/tools/app/-/settings/repository',
    })
  })
})

it('shortens an address', () => {
  expect(shortAddress('https://github.com/ada/site')).toBe('github.com/ada/site')
})
