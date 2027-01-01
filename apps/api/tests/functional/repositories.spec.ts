import app from '@adonisjs/core/services/app'
import encryption from '@adonisjs/core/services/encryption'
import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'
import Repository from '#app/repositories/models/repository'
import { Browser } from '#tests/browser'
import { type Answer, FakeGit, packet } from '#tests/git-stand-in'
import { logto } from '#tests/logto'

const PATH = '/api/repositories'
const ADVERTISED = { 'content-type': 'application/x-git-receive-pack-advertisement' }
const SERVICE = `${packet('# service=git-receive-pack\n')}0000`

const git = await new FakeGit().start()

async function signedIn(name = 'ada'): Promise<Browser> {
  logto.person = { sub: name, name }
  const browser = new Browser()
  await browser.signIn()
  return browser
}

const add = (browser: Browser, address: string, token = git.token) =>
  browser.call('POST', PATH, { address, token })

test.group('Repositories', (group) => {
  group.teardown(() => git.close())
  group.each.setup(() => {
    git.reset()
    return testUtils.db().truncate()
  })

  test('of GitLab are added with a token, that never comes back', async ({ assert }) => {
    const ada = await signedIn()
    const address = git.add('team/tools/app', { branch: 'release/2.x' })
    const added = await add(ada, address)
    assert.equal(added.status, 201)
    const saved = await Repository.firstOrFail()
    const repository = {
      id: saved.id,
      platform: 'gitlab',
      address,
      mainBranch: 'release/2.x',
      tokenCheckedAt: saved.updatedAt.toJSDate().toISOString(),
    }
    assert.deepEqual(added.body, { repository })
    assert.deepEqual((await ada.call('GET', PATH)).body, { repositories: [repository] })
    assert.deepEqual(git.requests, [
      'git-receive-pack /team/tools/app.git/info/refs',
      'git-upload-pack /team/tools/app.git/info/refs',
    ])

    assert.notInclude(saved.encryptedToken, git.token)
    assert.equal(encryption.decrypt(saved.encryptedToken, 'repository-token'), git.token)
    assert.isNull(encryption.decrypt(saved.encryptedToken))
    assert.notProperty(saved.serialize(), 'encryptedToken')
  })

  test('of GitHub are asked to GitHub', async ({ assert, cleanup }) => {
    const { fetch } = globalThis
    cleanup(() => {
      globalThis.fetch = fetch
    })
    globalThis.fetch = (input, init) =>
      fetch(String(input).replace(/^https:\/\/github\.com/, git.url), init)
    git.add('Eldenn/app')
    const { status, body } = await add(await signedIn(), 'https://GitHub.com/Eldenn/app.git')
    assert.equal(status, 201)
    assert.containSubset(body, {
      repository: {
        platform: 'github',
        address: 'https://github.com/Eldenn/app',
        mainBranch: 'main',
      },
    })
  })

  test('can be empty', async ({ assert }) => {
    const ada = await signedIn()
    const { status, body } = await add(ada, git.add('team/new', { branch: null }))
    assert.equal(status, 201)
    assert.containSubset(body, { repository: { mainBranch: null } })

    // As an old server says it.
    git.failure = {
      matches: /upload-pack/,
      answer: (response) =>
        response
          .writeHead(200, { 'content-type': 'application/x-git-upload-pack-advertisement' })
          .end(`${packet('# service=git-upload-pack\n')}00000000`),
    }
    assert.containSubset((await add(ada, git.add('team/old'))).body, {
      repository: { mainBranch: null },
    })
  })

  test('are there once, however the address is written', async ({ assert }) => {
    const ada = await signedIn()
    const address = git.add('team/app')
    assert.equal((await add(ada, `${address}.git/`)).status, 201)
    for (const same of [address, `${address}/`, address.replace('localhost', 'LOCALHOST')]) {
      const { status, body } = await add(ada, same)
      assert.equal(status, 409, same)
      assert.containSubset(body, { code: 'repository_known' })
    }
    assert.equal((await Repository.firstOrFail()).address, address)
    assert.lengthOf(await Repository.all(), 1)
    // Each person has their own.
    assert.equal((await add(await signedIn('grace'), address)).status, 201)
  })

  test('are not saved when the platform refuses, and say why', async ({ assert }) => {
    const ada = await signedIn()
    const address = git.add('team/app')
    const refused = async (at: string, status: number, code: string, token?: string) => {
      const answer = await add(ada, at, token)
      assert.equal(answer.status, status, code)
      assert.containSubset(answer.body, { code })
      assert.notInclude(JSON.stringify(answer.body), token ?? git.token)
    }
    await refused(address, 422, 'token_refused', 'glpat-wrong')
    await refused(git.add('team/read', { canPush: false }), 422, 'token_forbidden')
    await refused(`${git.url}/team/hidden`, 422, 'repository_missing')
    git.failure = { matches: /receive-pack/, answer: (response) => response.destroy() }
    await refused(address, 502, 'platform_unreachable')

    const answers: [number, string, number, Record<string, string>?][] = [
      [503, 'platform_busy', 429],
      [503, 'platform_busy', 403, { 'retry-after': '60' }],
      [503, 'platform_busy', 403, { 'x-ratelimit-remaining': '0' }],
      [502, 'platform_unreachable', 500],
      [422, 'not_git', 400],
    ]
    for (const [status, code, given, headers] of answers) {
      git.failure = {
        matches: /receive-pack/,
        answer: (response) => response.writeHead(given, headers).end(),
      }
      await refused(address, status, code)
    }
    // It can push, but not be cloned.
    git.failure = { matches: /upload-pack/, answer: (response) => response.writeHead(403).end() }
    await refused(address, 422, 'token_forbidden')
    assert.lengthOf(await Repository.all(), 0)
  })

  test('never send the token where a platform redirects', async ({ assert }) => {
    const address = git.add('team/app')
    const location = `${git.add('team/moved')}.git/info/refs?service=git-receive-pack`
    git.failure = {
      matches: /team\/app/,
      answer: (response) => response.writeHead(302, { location }).end(),
    }
    const { status, body } = await add(await signedIn(), address)
    assert.equal(status, 422)
    assert.containSubset(body, { code: 'not_git' })
    assert.deepEqual(git.requests, ['git-receive-pack /team/app.git/info/refs'])
    assert.lengthOf(await Repository.all(), 0)
  })

  test('are only what speaks Git', async ({ assert }) => {
    const ada = await signedIn()
    const address = git.add('team/app')
    const reference = 'f'.repeat(40)
    const bodies = [
      '<html></html>',
      '',
      `${packet('# service=git-upload-pack\n')}0000`,
      packet('# service=git-receive-pack\n'),
      `${SERVICE}0003`,
      `${SERVICE}fff5`,
      `${SERVICE}00`,
      `${SERVICE}${packet('ERR no\n')}`,
      `${SERVICE}${packet(`${reference} HEAD\n`)}`,
    ]
    const answers = [
      { body: '<html></html>', headers: { 'content-type': 'text/html' } },
      ...bodies.map((body) => ({ body, headers: ADVERTISED })),
    ]
    for (const { body, headers } of answers) {
      git.failure = {
        matches: /receive-pack/,
        answer: (response) => response.writeHead(200, headers).end(body),
      }
      assert.containSubset((await add(ada, address)).body, { code: 'not_git' }, body)
    }
    git.failure = undefined
    for (const branch of ['--upload-pack=x', 'a..b', 'a\u0007', 'b'.repeat(256)]) {
      assert.containSubset((await add(ada, git.add('team/app', { branch }))).body, {
        code: 'not_git',
      })
    }
    assert.lengthOf(await Repository.all(), 0)
  })

  test('are read no further than needed', async ({ assert }) => {
    const closed = Promise.withResolvers<void>()
    git.failure = {
      matches: /receive-pack/,
      answer: (response) => {
        response.on('close', closed.resolve)
        // Never ends.
        response.writeHead(200, ADVERTISED).write(SERVICE)
        response.write(packet(`${'f'.repeat(40)} HEAD\0ofs-delta\n`))
      },
    }
    assert.equal((await add(await signedIn(), git.add('team/app'))).status, 201)
    await closed.promise
  })

  test('are not waited for forever', async ({ assert, cleanup }) => {
    const { timeout } = AbortSignal
    cleanup(() => {
      AbortSignal.timeout = timeout
    })
    const ada = await signedIn()
    const address = git.add('team/app')
    AbortSignal.timeout = () => timeout.call(AbortSignal, 100)
    const silent: Answer[] = [
      () => {},
      (response) => {
        response.writeHead(200, ADVERTISED).write(SERVICE)
      },
    ]
    for (const answer of silent) {
      git.failure = { matches: /receive-pack/, answer }
      const { status, body } = await add(ada, address)
      assert.equal(status, 502)
      assert.containSubset(body, { code: 'platform_unreachable' })
    }
  })

  test('take another token, once it is checked', async ({ assert }) => {
    const ada = await signedIn()
    const address = git.add('team/app')
    await add(ada, address)
    const before = await Repository.firstOrFail()
    const path = `${PATH}/${before.id}/token`
    const refused = await ada.call('PUT', path, { token: 'glpat-wrong' })
    assert.equal(refused.status, 422)
    assert.containSubset(refused.body, { code: 'token_refused' })
    assert.equal((await Repository.firstOrFail()).encryptedToken, before.encryptedToken)

    const longAgo = new Date('2026-01-02T03:04:05Z')
    await Repository.query().update({ updatedAt: longAgo })
    git.token = 'glpat-new'
    git.add('team/app', { branch: 'trunk' })
    const { status, body } = await ada.call('PUT', path, { token: git.token })
    assert.equal(status, 200)
    const { encryptedToken, updatedAt } = await Repository.firstOrFail()
    assert.isAbove(updatedAt.toMillis(), longAgo.getTime())
    const tokenCheckedAt = updatedAt.toJSDate().toISOString()
    const repository = { id: before.id, platform: 'gitlab', address, mainBranch: 'trunk' }
    assert.deepEqual(body, { repository: { ...repository, tokenCheckedAt } })
    assert.equal(encryption.decrypt(encryptedToken, 'repository-token'), 'glpat-new')
  })

  test('are deleted with their token', async ({ assert }) => {
    const ada = await signedIn()
    await add(ada, git.add('team/app'))
    const path = `${PATH}/${(await Repository.firstOrFail()).id}`
    assert.equal((await ada.call('DELETE', path)).status, 204)
    assert.lengthOf(await Repository.all(), 0)
    assert.equal((await ada.call('DELETE', path)).status, 404)
  })

  test('refuse an address that is not safe, and a token that is not one', async ({ assert }) => {
    const ada = await signedIn()
    for (const address of [
      '',
      'gitlab.example.com/team/app',
      'http://gitlab.example.com/team/app',
      'ssh://git@github.com/team/app',
      'file:///etc/passwd',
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
      const { status, body } = await add(ada, address)
      assert.equal(status, 422, address)
      assert.containSubset(body, { errors: [{ field: 'address' }] })
    }
    const address = git.add('team/app')
    for (const token of ['', 'two words', 'line\nbreak', 'a'.repeat(501)]) {
      const { status, body } = await add(ada, address, token)
      assert.equal(status, 422)
      assert.containSubset(body, { errors: [{ field: 'token' }] })
      if (token !== '') assert.notInclude(JSON.stringify(body), token)
    }
    assert.lengthOf(git.requests, 0)
  })

  test('are reached without HTTPS on this machine only, never once installed', async ({
    assert,
    cleanup,
  }) => {
    const ada = await signedIn()
    const address = git.add('team/app')
    cleanup(() => {
      Reflect.deleteProperty(app, 'inProduction')
    })
    Object.defineProperty(app, 'inProduction', { value: true, configurable: true })
    assert.equal((await add(ada, address)).status, 422)
    assert.lengthOf(git.requests, 0)
  })

  test('need a person', async ({ assert }) => {
    for (const [method, path] of [
      ['GET', PATH],
      ['POST', PATH],
      ['PUT', `${PATH}/1/token`],
      ['DELETE', `${PATH}/1`],
    ] as const) {
      const { status, body } = await new Browser().call(method, path)
      assert.equal(status, 401)
      assert.containSubset(body, { code: 'signed_out' })
    }
  })

  test('belong to one person', async ({ assert }) => {
    await add(await signedIn(), git.add('team/app'))
    const { id, encryptedToken } = await Repository.firstOrFail()
    const grace = await signedIn('grace')
    assert.deepEqual((await grace.call('GET', PATH)).body, { repositories: [] })
    git.requests.length = 0
    for (const one of [id, 'x', 0, '99999999999']) {
      const replaced = await grace.call('PUT', `${PATH}/${one}/token`, { token: git.token })
      assert.equal(replaced.status, 404)
      assert.equal((await grace.call('DELETE', `${PATH}/${one}`)).status, 404)
    }
    assert.lengthOf(git.requests, 0)
    assert.equal((await Repository.firstOrFail()).encryptedToken, encryptedToken)
  })

  test('are never kept by a cache, nor changed by the page of another app', async ({ assert }) => {
    const ada = await signedIn()
    for (const browser of [ada, new Browser()]) {
      const { headers } = await browser.open(PATH)
      assert.equal(headers.get('cache-control'), 'private, no-store')
    }
    await add(ada, git.add('team/app'))
    const { id } = await Repository.firstOrFail()
    for (const [method, path] of [
      ['POST', PATH],
      ['PUT', `${PATH}/${id}/token`],
      ['DELETE', `${PATH}/${id}`],
    ] as const) {
      const headers = { origin: 'http://notes.coreloom.localhost' }
      assert.equal((await ada.open(path, { method, headers })).status, 403)
    }
    assert.lengthOf(await Repository.all(), 1)
  })
})
