import { setTimeout as sleep } from 'node:timers/promises'
import app from '@adonisjs/core/services/app'
import encryption from '@adonisjs/core/services/encryption'
import testUtils from '@adonisjs/core/services/test_utils'
import { PlaceError } from '@coreloom-terminal/spaces'
import { test } from '@japa/runner'
import Repository from '#app/repositories/models/repository'
import Space from '#app/spaces/models/space'
import { recoverSpaces, syncSpaces } from '#app/spaces/services/watch-spaces'
import User from '#app/users/models/user'
import { Browser } from '#tests/browser'
import { logto } from '#tests/logto'
import { FakePlace } from '#tests/place-stand-in'

const PATH = '/api/spaces'
const TOKEN = 'glpat-only/for@tests'
let place: FakePlace

async function signedIn(name = 'ada'): Promise<Browser> {
  logto.person = { sub: name, name, email: `${name}@coreloom.test`, email_verified: true }
  const browser = new Browser()
  await browser.signIn()
  return browser
}

async function repositoryOf(name: string, address: string, token = TOKEN): Promise<number> {
  const { id: userId } = await User.findByOrFail('logtoId', name)
  const { id } = await Repository.create({
    userId,
    platform: 'gitlab',
    address,
    mainBranch: 'main',
    encryptedToken: encryption.encrypt(token, undefined, 'repository-token'),
  })
  return id
}

/** Waits for what goes on behind an answer. */
async function settled(id: number): Promise<Space> {
  for (let left = 200; left > 0; left -= 1) {
    const space = await Space.query().where('id', id).preload('repositories').firstOrFail()
    if (!['creating', 'pausing', 'resuming', 'deleting'].includes(space.state)) return space
    await sleep(20)
  }
  throw new Error(`the space ${id} never settled`)
}

const idIn = (body: unknown): number => {
  const space = typeof body === 'object' && body && 'space' in body ? body.space : null
  if (typeof space === 'object' && space && 'id' in space) return Number(space.id)
  throw new Error(`no space in ${JSON.stringify(body)}`)
}

async function create(browser: Browser, repositoryIds: number[], name = 'Fix the login') {
  const { status, body } = await browser.call('POST', PATH, { name, repositoryIds })
  if (status !== 202) throw new Error(`${status} ${JSON.stringify(body)}`)
  const { id, branch, state, step, failure, placeId } = await settled(idIn(body))
  return { id, branch, state, step, failure, box: placeId ?? '' }
}

const failsWith = (error: Error) => async () => {
  throw error
}

// Before the other group, which binds a stand-in.
test.group('Spaces without E2B', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('are listed, and say what is missing to make one', async ({ assert }) => {
    const ada = await signedIn()
    assert.deepEqual(await ada.call('GET', PATH), {
      status: 200,
      body: { spaces: [], room: { taken: 0, limit: 3 } },
    })
    const { status, body } = await ada.call('POST', PATH, { name: 'x', repositoryIds: [] })
    assert.equal(status, 503)
    assert.containSubset(body, { code: 'spaces_unavailable' })
  })
})

test.group('Spaces', (group) => {
  group.each.setup(async () => {
    place = await FakePlace.start()
    app.container.bindValue('spaces.place', place)
    const truncate = await testUtils.db().truncate()
    return async () => {
      await truncate()
      await place.close()
    }
  })

  test('are made behind the answer, and say what they are at', async ({ assert }) => {
    const ada = await signedIn()
    const id = await repositoryOf('ada', await place.repository('team/app'))
    const image = Promise.withResolvers<void>()
    place.before.prepare = () => image.promise
    const answer = await ada.call('POST', PATH, { name: ' Réparer l’accès ', repositoryIds: [id] })
    assert.equal(answer.status, 202)
    const spaceId = idIn(answer.body)
    const show = () => ada.call('GET', `${PATH}/${spaceId}`)
    assert.containSubset((await show()).body, {
      space: {
        name: 'Réparer l’accès',
        state: 'creating',
        step: 'image',
        repositories: [
          { repositoryId: id, address: 'https://git.test/team/app', folder: 'app', cloned: false },
        ],
      },
    })
    image.resolve()
    const { branch, placeId } = await settled(spaceId)
    assert.match(branch, /^terminal\/reparer-l-acces-[\da-f]{6}$/)
    assert.containSubset((await show()).body, {
      space: { state: 'running', step: null, failure: null, repositories: [{ cloned: true }] },
    })
    assert.equal(await place.type(placeId ?? '', 'git -C app branch --show-current'), `${branch}\n`)
  })

  test('three on one repository do not get in the way of each other', async ({ assert }) => {
    const ada = await signedIn()
    const id = await repositoryOf('ada', await place.repository('team/app'))
    const spaces = await Promise.all([create(ada, [id]), create(ada, [id]), create(ada, [id])])
    assert.lengthOf(new Set(spaces.map(({ branch }) => branch)), 3)
    for (const { box } of spaces) {
      await place.type(
        box,
        'cd app && echo mine > file && git add . && git commit -qm mine && git push -q',
      )
    }
    const [first] = spaces
    const branches = await place.type(first?.box ?? '', 'cd app && git fetch -q && git branch -r')
    for (const { branch } of spaces) assert.include(branches, `origin/${branch}`)
  })

  test('receive the tokens of their repositories only, never in a command', async ({ assert }) => {
    const ada = await signedIn()
    const app = await repositoryOf('ada', await place.repository('team/app'))
    await repositoryOf('ada', await place.repository('team/other'))
    const { box } = await create(ada, [app])
    const ask = (name: string) =>
      place.type(
        box,
        `printf 'protocol=https\\nhost=git.test\\npath=team/${name}.git\\n\\n' | git credential fill`,
      )
    assert.include(await ask('app'), `password=${TOKEN}\n`)
    await assert.rejects(() => ask('other'))
    assert.equal(await place.type(box, 'git config user.email'), 'ada@coreloom.test\n')
    assert.isAbove(place.commands.length, 0)
    for (const command of place.commands) {
      assert.notInclude(command, TOKEN)
      assert.notInclude(command, encodeURIComponent(TOKEN))
    }
  })

  test('open on several repositories, on an empty one, or on none', async ({ assert }) => {
    const ada = await signedIn()
    const ids = [
      await repositoryOf('ada', await place.repository('team/app')),
      await repositoryOf('ada', await place.repository('other/app')),
      await repositoryOf('ada', await place.repository('team/new', { empty: true })),
    ]
    const { box, state } = await create(ada, ids)
    assert.equal(state, 'running')
    assert.equal(await place.type(box, 'ls'), 'new\nother-app\nteam-app\n')
    const empty = await create(ada, [])
    assert.equal(empty.state, 'running')
    assert.equal(await place.type(empty.box, 'ls -A'), '')
  })

  test('are paused and resumed, with the token of the day', async ({ assert }) => {
    const ada = await signedIn()
    const repositoryId = await repositoryOf('ada', await place.repository('team/app'))
    const { id, box } = await create(ada, [repositoryId])
    const paused = await ada.call('POST', `${PATH}/${id}/pause`)
    assert.equal(paused.status, 202)
    assert.containSubset(paused.body, { space: { state: 'pausing' } })
    assert.equal((await settled(id)).state, 'paused')
    assert.equal(place.spaces.get(box)?.state, 'paused')
    assert.equal((await ada.call('POST', `${PATH}/${id}/pause`)).status, 409)

    const repository = await Repository.findOrFail(repositoryId)
    await repository
      .merge({ encryptedToken: encryption.encrypt('glpat-new', undefined, 'repository-token') })
      .save()
    assert.equal((await ada.call('POST', `${PATH}/${id}/resume`)).status, 202)
    assert.equal((await settled(id)).state, 'running')
    assert.include(await place.type(box, 'cat ~/.git-credentials'), 'glpat-new')
  })

  test('stop at the limit, even when asked together', async ({ assert }) => {
    const ada = await signedIn()
    const [first] = [await create(ada, []), await create(ada, [])]
    const answers = await Promise.all(
      [1, 2, 3].map(() => ada.call('POST', PATH, { name: 'One more', repositoryIds: [] })),
    )
    assert.deepEqual(answers.map(({ status }) => status).sort(), [202, 409, 409])
    const refused = answers.find(({ status }) => status === 409)
    assert.containSubset(refused?.body, { code: 'spaces_limit', details: { limit: 3 } })
    for (const { status, body } of answers) if (status === 202) await settled(idIn(body))

    // A paused one makes room, then has to wait for some.
    await ada.call('POST', `${PATH}/${first?.id}/pause`)
    await settled(first?.id ?? 0)
    await create(ada, [])
    const resumed = await ada.call('POST', `${PATH}/${first?.id}/resume`)
    assert.containSubset(resumed.body, { code: 'spaces_limit' })
    assert.equal((await settled(first?.id ?? 0)).state, 'paused')
  })

  test('say what was not pushed before they are deleted', async ({ assert }) => {
    const ada = await signedIn()
    const { id, box } = await create(ada, [
      await repositoryOf('ada', await place.repository('team/app')),
      await repositoryOf('ada', await place.repository('team/clean')),
    ])
    await place.type(box, 'cd app && touch a b && git add a && git stash -q && touch c')
    await place.type(
      box,
      'cd app && git checkout -q --detach && git commit -q --allow-empty -m lost',
    )
    await place.type(box, 'touch notes.txt')
    // Reading wakes a paused one up: it goes back to sleep.
    await ada.call('POST', `${PATH}/${id}/pause`)
    await settled(id)
    const refused = await ada.call('DELETE', `${PATH}/${id}`)
    assert.equal(refused.status, 409)
    assert.containSubset(refused.body, {
      code: 'space_unpushed',
      details: {
        repositories: [{ folder: 'app', changes: 2, commits: 1, stashes: 1 }],
        others: ['notes.txt'],
      },
    })
    assert.equal((await settled(id)).state, 'paused')
    for (let left = 100; left > 0 && place.spaces.get(box)?.state !== 'paused'; left -= 1) {
      await sleep(10)
    }
    assert.equal(place.spaces.get(box)?.state, 'paused')

    assert.equal((await ada.call('DELETE', `${PATH}/${id}?discard=true`)).status, 204)
    assert.isNull(await Space.find(id))
    assert.equal(place.spaces.size, 0)
  })

  test('are deleted at once when everything was pushed', async ({ assert }) => {
    const ada = await signedIn()
    const { id, box } = await create(ada, [
      await repositoryOf('ada', await place.repository('team/app')),
      await repositoryOf('ada', await place.repository('team/new', { empty: true })),
    ])
    await place.type(box, 'cd app && git commit -q --allow-empty -m done && git push -q')
    assert.equal((await ada.call('DELETE', `${PATH}/${id}`)).status, 204)
    assert.equal(place.spaces.size, 0)
  })

  test('are not deleted when nobody knows what was not pushed', async ({ assert }) => {
    const ada = await signedIn()
    const { id, box } = await create(ada, [
      await repositoryOf('ada', await place.repository('team/app')),
    ])
    await place.type(box, 'rm -rf app/.git')
    const refused = await ada.call('DELETE', `${PATH}/${id}`)
    assert.equal(refused.status, 409)
    assert.containSubset(refused.body, { code: 'space_unchecked' })
    assert.equal(place.spaces.size, 1)

    place.before.remove = failsWith(new PlaceError('unreachable'))
    const kept = await ada.call('DELETE', `${PATH}/${id}?discard=true`)
    assert.equal(kept.status, 502)
    assert.containSubset(kept.body, { code: 'e2b_unavailable' })
    assert.containSubset(await settled(id), { state: 'running', failure: 'e2b_unreachable' })
  })

  test('say why they could not be made, and hold no memory', async ({ assert }) => {
    const ada = await signedIn()
    const missing = await repositoryOf('ada', 'https://git.test/team/missing')
    assert.containSubset(await create(ada, [missing]), {
      state: 'failed',
      step: 'clone',
      failure: 'clone_failed',
      box: '',
    })
    assert.equal(place.spaces.size, 0)
    for (const [trouble, failure] of [
      ['unreachable', 'e2b_unreachable'],
      ['key-refused', 'e2b_key_refused'],
      ['no-memory', 'no_memory'],
    ] as const) {
      place.before.create = failsWith(new PlaceError(trouble))
      const { id, ...space } = await create(ada, [])
      assert.containSubset(space, { state: 'failed', step: 'start', failure })
      assert.equal((await ada.call('DELETE', `${PATH}/${id}`)).status, 204)
    }
  })

  test('stay paused when there is no memory left', async ({ assert }) => {
    const ada = await signedIn()
    const { id } = await create(ada, [])
    await ada.call('POST', `${PATH}/${id}/pause`)
    await settled(id)
    place.before.wake = failsWith(new PlaceError('no-memory'))
    await ada.call('POST', `${PATH}/${id}/resume`)
    assert.containSubset(await settled(id), { state: 'paused', failure: 'no_memory' })
  })

  test('are found again after a restart, but for what was interrupted', async ({ assert }) => {
    const ada = await signedIn()
    const spaces = [await create(ada, []), await create(ada, []), await create(ada, [])]
    const [kept, asleep, gone] = spaces.map(({ id }) => id)
    const asleepBox = place.spaces.get(spaces[1]?.box ?? '')
    if (asleepBox) asleepBox.state = 'paused'
    place.spaces.delete(spaces[2]?.box ?? '')
    const { id: userId } = await User.findByOrFail('logtoId', 'ada')
    const { id: half } = await Space.create({
      userId,
      name: 'Half',
      branch: 'terminal/half',
      state: 'creating',
      step: 'clone',
      placeId: (await place.create('Half')).id,
    })
    await Space.query()
      .where('id', kept ?? 0)
      .update({ state: 'pausing' })

    await recoverSpaces(place)
    const running = await syncSpaces(place)
    assert.deepEqual(
      running.map(({ id }) => id),
      [spaces[0]?.box],
    )
    assert.equal((await settled(kept ?? 0)).state, 'running')
    assert.equal((await settled(asleep ?? 0)).state, 'paused')
    assert.equal((await settled(gone ?? 0)).state, 'lost')
    assert.containSubset(await settled(half), { state: 'failed', failure: 'interrupted' })
    assert.equal(place.spaces.size, 2)
    assert.equal((await ada.call('DELETE', `${PATH}/${gone}`)).status, 204)
  })

  test('belong to one person', async ({ assert }) => {
    const ada = await signedIn()
    const repositoryId = await repositoryOf('ada', await place.repository('team/app'))
    const { id } = await create(ada, [])
    const grace = await signedIn('grace')
    assert.deepEqual((await grace.call('GET', PATH)).body, {
      spaces: [],
      room: { taken: 1, limit: 3 },
    })
    for (const [method, path] of [
      ['GET', `${PATH}/${id}`],
      ['POST', `${PATH}/${id}/pause`],
      ['POST', `${PATH}/${id}/resume`],
      ['DELETE', `${PATH}/${id}?discard=true`],
    ] as const) {
      const { status, body } = await grace.call(method, path)
      assert.equal(status, 404, `${method} ${path}`)
      assert.containSubset(body, { code: 'not_found' })
    }
    const stolen = await grace.call('POST', PATH, { name: 'Mine', repositoryIds: [repositoryId] })
    assert.equal(stolen.status, 404)
    assert.equal((await settled(id)).state, 'running')

    const nobody = new Browser()
    assert.equal((await nobody.call('GET', PATH)).status, 401)
    assert.equal((await nobody.call('POST', PATH, { name: 'x', repositoryIds: [] })).status, 401)
  })

  test('need a name, and repositories given once', async ({ assert }) => {
    const ada = await signedIn()
    for (const input of [
      { name: ' ', repositoryIds: [] },
      { name: 'x'.repeat(101), repositoryIds: [] },
      { name: 'x' },
      { name: 'x', repositoryIds: [1, 1] },
      { name: 'x', repositoryIds: ['1; ls'] },
      { name: 'x', repositoryIds: [2 ** 31] },
    ]) {
      const { status } = await ada.call('POST', PATH, input)
      assert.equal(status, 422, JSON.stringify(input))
    }
  })
})
