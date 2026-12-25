import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Output } from '../src/lib/api.ts'
import type { House, Visit } from '../src/outing/store.ts'

const calls = vi.hoisted(() => ({ call: vi.fn<(name: string, input?: unknown) => Promise<unknown>>() }))
const saved = vi.hoisted(() => new Map<string, string>())
vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }))
vi.mock('../src/lib/storage', () => {
  const store = {
    get: (key: string) => saved.get(key) ?? null,
    set: (key: string, value: string | null) => {
      if (value === null) saved.delete(key)
      else saved.set(key, value)
    },
  }
  return { storage: store, secrets: store }
})
vi.mock('../src/lib/uuid', () => ({ uuid: () => crypto.randomUUID() }))
vi.mock('../src/lib/api', () => {
  class ApiError extends Error {
    readonly status: number
    constructor(message: string, status: number) {
      super(message)
      this.status = status
    }
  }
  return { ApiError, call: calls.call }
})

const hour = 3_600_000
const start = Date.parse('2030-05-04T14:00:00Z')
const at = (hours: number) => new Date(start + hours * hour).toISOString()
const house = (id: string, more: Partial<House> = {}): House => ({
  id,
  address: `${id} Oak St`,
  unit: '',
  lon: -84,
  lat: 39,
  doNotVisit: false,
  skip: false,
  visited: false,
  ...more,
})
const [one, two, three] = [house('one'), house('two'), house('three')]

/** A small stand-in for the server, which keeps what it is sent. */
let kept: Map<string, Pick<Visit, 'houseId' | 'id'>>
let refuse: (visit: { houseId: string }) => { status: number } | 'no signal' | undefined
const outing = (id = 'walk', endsAt = at(2)): Output<'getOuting'> => ({
  id,
  name: 'Oak Street',
  startsAt: at(-1),
  endsAt,
  formId: null,
  questions: [],
  defaults: [
    { id: 'gift', name: 'Handed out', type: 'text', options: [], visibleTo: [], value: 'Booklet' },
    { id: 'blank', name: 'Mood', type: 'text', options: [], visibleTo: [], value: null },
  ],
  houses: [one, two, three],
  visits: [],
})

/** Loads the store afresh, as when the app is opened. */
async function openApp() {
  vi.resetModules()
  const [store, session, { ApiError }] = await Promise.all([
    import('../src/outing/store.ts'),
    import('../src/lib/session.ts'),
    import('../src/lib/api.ts'),
  ])
  calls.call.mockImplementation((name, input) => {
    if (name === 'getOuting') return Promise.resolve(outing((input as { id: string }).id))
    if (name === 'removeVisit') {
      kept.delete((input as Visit).id)
      return Promise.resolve()
    }
    const { visits } = input as { visits: Visit[] }
    for (const visit of visits) {
      const problem = refuse(visit)
      if (problem === 'no signal') return Promise.reject(new TypeError('Failed to fetch'))
      if (problem) return Promise.reject(new ApiError('Refused.', problem.status))
    }
    for (const visit of visits) kept.set(visit.id, visit)
    return Promise.resolve()
  })
  return { ...store, ...session }
}
const signedIn = { token: 'token', email: 'marcy@example.com', church: 'chapel' }
const housesKept = () => [...kept.values()].map(({ houseId }) => houseId).toSorted()
const settle = () => vi.advanceTimersByTimeAsync(0)
/** The store tries again by itself every half minute. */
const later = () => vi.advanceTimersByTimeAsync(31_000)

beforeEach(() => {
  vi.useFakeTimers({ now: start })
  saved.clear()
  saved.set('session', JSON.stringify(signedIn))
  kept = new Map()
  refuse = () => undefined
})
afterEach(() => {
  vi.clearAllTimers()
  vi.useRealTimers()
})

test('a marked house is sent with what is handed out everywhere', async () => {
  const app = await openApp()
  await app.openOuting('walk')
  app.mark(one)
  app.mark(one)
  await settle()
  expect([...kept.values()]).toMatchObject([{ houseId: 'one', answers: { gift: 'Booklet' }, result: null }])
  expect(app.outingState().visits).toMatchObject([{ houseId: 'one', sent: true, mine: true }])
})

test('houses to skip or leave alone are never marked', async () => {
  const app = await openApp()
  await app.openOuting('walk')
  app.mark(house('one', { skip: true }))
  app.mark(house('two', { doNotVisit: true }))
  await settle()
  expect(app.outingState().visits).toEqual([])
})

test.each([
  [house('one'), 'open'],
  [house('one', { skip: true }), 'skip'],
  [house('one', { skip: true, visited: true }), 'visited'],
  [house('one', { visited: true, doNotVisit: true }), 'barred'],
])('%o is %s', async (given, state) => {
  const { stateOf } = await openApp()
  expect(stateOf(given, [])).toBe(state)
})

test('visits made without a signal survive closing the app and send later', async () => {
  refuse = () => 'no signal'
  let app = await openApp()
  await app.openOuting('walk')
  app.mark(one)
  app.mark(two)
  await settle()
  expect(app.outingState().offline).toBe(true)
  expect(housesKept()).toEqual([])

  app = await openApp()
  expect(app.outingState().visits).toHaveLength(2)
  refuse = () => undefined
  await later()
  expect(housesKept()).toEqual(['one', 'two'])
  expect(app.outingState()).toMatchObject({ offline: false, problem: null })
})

test('one refused visit does not hold up the rest', async () => {
  refuse = () => 'no signal'
  const app = await openApp()
  await app.openOuting('walk')
  for (const each of [one, two, three]) app.mark(each)
  await settle()
  refuse = ({ houseId }) => (houseId === 'two' ? { status: 403 } : undefined)
  await later()
  expect(housesKept()).toEqual(['one', 'three'])
  expect(app.outingState().problem).toBe('Refused.')

  app.discard()
  expect(app.outingState().problem).toBeNull()
  expect(app.outingState().visits.map(({ houseId }) => houseId)).toEqual(['three', 'one'])
})

test.each([401, 500])('error %i stops at once, and nothing is given up on', async (status) => {
  refuse = () => 'no signal'
  const app = await openApp()
  await app.openOuting('walk')
  app.mark(one)
  app.mark(two)
  await settle()
  refuse = () => ({ status })
  calls.call.mockClear()
  await later()
  expect(calls.call).toHaveBeenCalledOnce()
  expect(app.outingState()).toMatchObject({ offline: false, problem: 'Refused.' })
  refuse = () => undefined
  await later()
  expect(housesKept()).toEqual(['one', 'two'])
})

test('changes made while a visit is being sent are all sent too', async () => {
  const app = await openApp()
  await app.openOuting('walk')
  app.mark(one)
  const [visit] = app.outingState().visits
  if (visit) {
    app.change(visit.id, { result: 'talked' })
    app.change(visit.id, { answers: { gift: 'Bible' } })
  }
  await settle()
  expect([...kept.values()]).toMatchObject([{ houseId: 'one', result: 'talked', answers: { gift: 'Bible' } }])
})

test('a visit taken back and marked again replaces the first', async () => {
  const app = await openApp()
  await app.openOuting('walk')
  app.mark(one)
  await settle()
  refuse = () => 'no signal'
  const [visit] = app.outingState().visits
  if (visit) app.change(visit.id, { removed: true })
  app.mark(one)
  await settle()
  refuse = () => undefined
  await later()
  expect(housesKept()).toEqual(['one'])
  expect([...kept.keys()]).not.toContain(visit?.id)
})

test('undoing "do not return" opens the house again, also after the server heard of it', async () => {
  const app = await openApp()
  await app.openOuting('walk')
  app.mark(one)
  await settle()
  const visit = { ...app.outingState().visits[0], result: 'do_not_return' }
  const walk = outing()
  calls.call.mockResolvedValueOnce({
    ...walk,
    houses: walk.houses.map((each) => ({ ...each, doNotVisit: each.id === 'one' })),
    visits: [visit],
  })
  await app.openOuting('walk')
  const { visits } = app.outingState()
  expect(app.stateOf(house('one', { doNotVisit: true }), visits)).toBe('barred')
  for (const each of visits) app.change(each.id, { result: null })
  const after = app.outingState()
  expect(after.outing?.houses.map((each) => app.stateOf(each, after.visits))).toEqual(['visited', 'open', 'open'])
})

test('finishing erases every address, and keeps unsent visits until they send', async () => {
  refuse = () => 'no signal'
  const app = await openApp()
  await app.openOuting('walk')
  app.mark(one)
  await app.finish()
  expect(saved.get('outing')).not.toContain('Oak St')
  expect(app.outingState().visits).toHaveLength(1)
  refuse = () => undefined
  await later()
  expect(housesKept()).toEqual(['one'])
  expect(saved.has('outing')).toBe(false)
})

test('an outing that has ended erases itself', async () => {
  const app = await openApp()
  await app.openOuting('walk')
  expect(saved.has('outing')).toBe(true)
  await vi.advanceTimersByTimeAsync(2 * hour + 60_000)
  expect(saved.has('outing')).toBe(false)
  expect(app.outingState().outing).toBeNull()
})

test.each([
  ['signing out', { token: null, email: null, church: null }],
  ['changing church', { church: 'another' }],
])('%s erases the outing', async (_, change) => {
  const app = await openApp()
  await app.openOuting('walk')
  app.setSession(change)
  expect(app.outingState().outing).toBeNull()
  expect(saved.has('outing')).toBe(false)
})

test('a sign-in that ran out keeps the outing, and never sends it as someone else', async () => {
  refuse = () => 'no signal'
  const app = await openApp()
  await app.openOuting('walk')
  app.mark(one)
  await settle()
  refuse = () => undefined
  app.setSession({ token: null })
  await later()
  expect(app.outingState().visits).toHaveLength(1)
  expect(housesKept()).toEqual([])
  app.setSession({ token: 'other', email: 'someone@example.com' })
  await later()
  expect(housesKept()).toEqual([])
  expect(app.outingState().visits).toEqual([])
})

test('a new outing waits until the last one has been sent', async () => {
  refuse = () => 'no signal'
  const app = await openApp()
  await app.openOuting('walk')
  app.mark(one)
  await settle()
  await expect(app.openOuting('next')).rejects.toThrow('still waiting for a signal')
  refuse = () => undefined
  await app.openOuting('next')
  expect(housesKept()).toEqual(['one'])
  expect(app.outingState()).toMatchObject({ outingId: 'next', visits: [] })
})

test('looking back at a finished outing saves nothing on the phone', async () => {
  const app = await openApp()
  calls.call.mockResolvedValue(outing('old', at(-1)))
  await app.openOuting('old')
  expect(app.outingState().outing?.id).toBe('old')
  expect(saved.has('outing')).toBe(false)
})

test('a house marked and sent during a slow download is not lost', async () => {
  const app = await openApp()
  await app.openOuting('walk')
  const { promise, resolve } = Promise.withResolvers<unknown>()
  calls.call.mockReturnValueOnce(promise)
  const download = app.openOuting('walk')
  app.mark(two)
  await settle()
  expect(housesKept()).toEqual(['two'])
  resolve(outing())
  await download
  expect(app.outingState().visits).toMatchObject([{ houseId: 'two', sent: true }])
})

test('nothing is sent until the church is chosen again', async () => {
  refuse = () => 'no signal'
  const app = await openApp()
  await app.openOuting('walk')
  app.mark(one)
  await settle()
  refuse = () => undefined
  app.setSession({ church: null })
  await later()
  expect(housesKept()).toEqual([])
  app.setSession({ church: 'chapel' })
  await later()
  expect(housesKept()).toEqual(['one'])
})

test.each(['finishing', 'signing out'])('a download that arrives after %s is thrown away', async (how) => {
  const app = await openApp()
  await app.openOuting('walk')
  const { promise, resolve } = Promise.withResolvers<unknown>()
  calls.call.mockReturnValueOnce(promise)
  const download = app.openOuting('walk')
  if (how === 'finishing') await app.finish()
  else app.setSession({ token: null, email: null, church: null })
  resolve(outing())
  await download
  expect(app.outingState().outing).toBeNull()
  expect(saved.get('outing') ?? '').not.toContain('Oak St')
})

test('a first download that arrives after signing out keeps nothing', async () => {
  const app = await openApp()
  const { promise, resolve } = Promise.withResolvers<unknown>()
  calls.call.mockReturnValueOnce(promise)
  const download = app.openOuting('walk')
  app.setSession({ token: null, email: null, church: null })
  app.setSession({ token: 'other', email: 'someone@example.com', church: 'chapel' })
  resolve(outing())
  await download
  expect(app.outingState().outing).toBeNull()
  expect(saved.get('outing') ?? '').not.toContain('Oak St')
})

test('your own visit comes before a newer one by someone else', async () => {
  const app = await openApp()
  await app.openOuting('walk')
  app.mark(one)
  const [mine] = app.outingState().visits
  const theirs = { ...mine, id: 'theirs', mine: false } as Visit
  expect(app.visitAt([theirs, ...app.outingState().visits], 'one')?.id).toBe(mine?.id)
  expect(app.visitAt([theirs], 'one')?.id).toBe('theirs')
})
