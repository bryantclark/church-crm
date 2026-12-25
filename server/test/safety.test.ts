import { randomUUID } from 'node:crypto'
import { beforeEach, expect, test } from 'vitest'
import { appDb, as } from '../src/db.ts'
import { aiDb, at, caller, days, fieldNamed, find, homeOf, makeChurch, signIn } from './helpers.ts'

let it: Awaited<ReturnType<typeof makeChurch>>
beforeEach(async () => {
  it = await makeChurch()
})

/** An outing the volunteer is on, with one house for each address. */
async function makeOuting(addresses: string[]) {
  const { pastor } = it.as
  const houses: string[] = []
  for (const address of addresses) {
    houses.push(await homeOf(pastor, (await pastor('savePerson', { name: 'Sam', address: at(address) })).id))
  }
  const { id } = await pastor('saveOuting', {
    name: 'Walk',
    startsAt: days(-1),
    endsAt: days(1),
    formId: null,
    volunteerIds: [it.ids.outreach],
    houseIds: houses,
  })
  return { id, houses }
}
const visit = (houseId = '', result: 'do_not_return' | 'talked' | null = null, visitedAt = days(0)) => ({
  id: randomUUID(),
  houseId,
  visitedAt,
  result,
  answers: {},
})
const utcDay = (date: Date) => date.toISOString().slice(0, 10)
const isBarred = async (id = '') => (await it.as.pastor('getHouse', { id })).doNotVisitAt !== null

test("nobody can finish or undo someone else's work", async () => {
  const { pastor, admin, attendance, outreach } = it.as
  const { id: personId } = await pastor('savePerson', { name: 'Vera' })
  await pastor('assignVisit', { personId, userId: it.ids.visitation })
  const { id } = find(await pastor('listVisits'))
  for (const call of [attendance, outreach]) await call('completeVisit', { id })
  expect(await pastor('listVisits')).toHaveLength(1)

  const { id: outingId, houses } = await makeOuting(['1 Mine St'])
  const mine = visit(houses[0])
  await pastor('uploadVisits', { outingId, visits: [mine] })
  for (const call of [admin, attendance, outreach]) await call('removeVisit', { id: mine.id })
  expect((await pastor('getOuting', { id: outingId })).visits).toHaveLength(1)
})

test('someone who left a church cannot change what they did there', async () => {
  const { id: outingId, houses } = await makeOuting(['1 Left St', '2 Left St'])
  const mine = visit(houses[0], 'talked')
  await it.as.outreach('uploadVisits', { outingId, visits: [mine] })
  const volunteer = find(await it.as.pastor('listStaff'), ({ id }) => id === it.ids.outreach)
  await it.as.pastor('setStaff', { ...volunteer, roles: [] })

  const { token } = await signIn(volunteer.email)
  const { id: church } = await caller(token)('createChurch', { name: 'Elsewhere', pastor: 'Me' })
  const elsewhere = caller(token, church)
  const moved = { ...mine, houseId: houses[1] ?? '', result: 'do_not_return' as const }
  await expect(elsewhere('uploadVisits', { outingId, visits: [moved] })).rejects.toThrow('403')
  await elsewhere('removeVisit', { id: mine.id })
  expect((await it.as.pastor('getOuting', { id: outingId })).visits).toMatchObject([{ id: mine.id, result: 'talked' }])
})

test('deleting an outing deletes its visits', async () => {
  const { id, houses } = await makeOuting(['1 Gone St'])
  await it.as.outreach('uploadVisits', { outingId: id, visits: [visit(houses[0], 'talked')] })
  await it.as.pastor('deleteOuting', { id })
  expect((await it.as.pastor('getHouse', { id: houses[0] ?? '' })).visits).toEqual([])
})

test('a hidden address stays hidden when two people change it at once', async () => {
  const { pastor, admin } = it.as
  const { id } = await pastor('savePerson', { name: 'Hid', address: at('1 Hid St'), addressHidden: true })
  for (let round = 0; round < 10; round += 1) {
    await Promise.all([
      pastor('savePerson', { id, address: at(`${round} Pastor St`) }),
      admin('savePerson', { id, address: at(`${round} Admin St`) }),
    ])
    expect((await pastor('getPerson', { id })).houses).toMatchObject([{ hidden: true }])
  }
})

test('undoing "do not return" works when the phone\'s clock is fast', async () => {
  const { id: outingId, houses } = await makeOuting(['1 Fast St'])
  const tapped = visit(houses[0], 'do_not_return', days(1 / 24))
  await it.as.outreach('uploadVisits', { outingId, visits: [tapped] })
  expect(await isBarred(houses[0])).toBe(true)
  await it.as.outreach('uploadVisits', { outingId, visits: [{ ...tapped, result: null }] })
  expect(await isBarred(houses[0])).toBe(false)
})

test('one volunteer\'s "do not return" survives another taking theirs back', async () => {
  const addresses = Array.from({ length: 12 }, (_, n) => `${n + 1} Both St`)
  const { id: outingId, houses } = await makeOuting(addresses)
  const first = houses.map((house) => visit(house, 'do_not_return'))
  await it.as.outreach('uploadVisits', { outingId, visits: first })
  await Promise.all(
    first.flatMap(({ id, houseId }) => [
      it.as.outreach('removeVisit', { id }),
      it.as.admin('uploadVisits', { outingId, visits: [visit(houseId, 'do_not_return')] }),
    ]),
  )
  for (const house of houses) expect(await isBarred(house)).toBe(true)
})

test('two pastors removing each other leave one', async () => {
  const { as: calls, ids } = it
  const staff = await calls.pastor('listStaff')
  const me = find(staff, ({ id }) => id === ids.pastor)
  const other = find(staff, ({ id }) => id === ids.admin)
  await calls.pastor('setStaff', { ...other, roles: ['pastor'] })
  const results = await Promise.allSettled([
    calls.pastor('setStaff', { ...other, roles: [] }),
    calls.admin('setStaff', { ...me, roles: [] }),
  ])
  expect(results.map(({ status }) => status).toSorted()).toEqual(['fulfilled', 'rejected'])
})

test('a survey cannot ask what volunteers cannot see', async () => {
  const { pastor } = it.as
  const { id } = await pastor('saveField', {
    appliesTo: 'visit',
    name: 'Private',
    type: 'text',
    visibleTo: ['pastor', 'admin'],
  })
  await expect(pastor('saveForm', { name: 'Survey', fieldIds: [id] })).rejects.toThrow('Outreach can\'t see \\"Private')
})

test('people assigned to someone who stops visiting are free again', async () => {
  const { pastor } = it.as
  const { id: personId } = await pastor('savePerson', { name: 'Fay' })
  await pastor('assignVisit', { personId, userId: it.ids.visitation })
  const worker = find(await pastor('listStaff'), ({ id }) => id === it.ids.visitation)
  await pastor('setStaff', { ...worker, roles: ['attendance'] })
  expect(await pastor('listVisits')).toEqual([])
  await pastor('setStaff', { ...worker, roles: ['visitation'] })
  expect(await it.as.visitation('listPeople')).toEqual([])
})

test('each church has its own name for the same person', async () => {
  const other = await makeChurch()
  const shared = { email: `${randomUUID()}@example.com`, roles: ['attendance' as const] }
  await it.as.pastor('setStaff', { ...shared, name: 'Bob (ask Sue)' })
  await other.as.pastor('setStaff', { ...shared, name: 'Robert' })
  const names = async (church: typeof it) => (await church.as.pastor('listStaff')).map(({ name }) => name)
  expect(await names(other)).toContain('Robert')
  expect(await names(it)).toContain('Bob (ask Sue)')
})

test('the names of private fields stay private', async () => {
  await it.as.pastor('saveField', { appliesTo: 'person', name: 'Secret', type: 'text', visibleTo: ['pastor'] })
  await fieldNamed(it.as.pastor, 'Secret')
  for (const role of ['admin', 'visitation', 'attendance', 'outreach'] as const) {
    expect((await it.as[role]('listFields')).map(({ name }) => name)).not.toContain('Secret')
  }
})

test("the order of an assistant's list gives nobody away", async () => {
  const { pastor } = it.as
  await pastor('allowAssistants', { allow: true })
  for (let n = 0; n < 8; n += 1) await pastor('savePerson', { name: `Person ${n}`, status: 'member' })
  const tickets = async (user: string) => {
    const who = { user, church: it.church }
    const rows = await as(who, (sql) => sql<{ ticket: string }[]>`select ticket from ai_people()`, aiDb)
    return rows.map(({ ticket }) => ticket)
  }
  for (const user of [it.ids.pastor, it.ids.admin]) {
    const found = await tickets(user)
    expect(found).toHaveLength(8)
    expect(found).toEqual(found.toSorted())
  }
})

test('no login can read where people live from table statistics', async () => {
  for (const db of [aiDb, appDb]) {
    await expect(db`select st_estimatedextent('public', 'house', 'location')`).rejects.toThrow('permission denied')
  }
})

test('a Sunday evening belongs to the same week as its morning', async () => {
  const { pastor } = it.as
  await pastor('allowAssistants', { allow: true })
  // In New York. The evening is already Monday in UTC, when the next week starts.
  const sunday = new Date(Date.now() - 14 * 86_400_000)
  sunday.setUTCDate(sunday.getUTCDate() - sunday.getUTCDay())
  const next = new Date(sunday.getTime() + 86_400_000)
  await pastor('saveGathering', { name: 'Morning', startsAt: `${utcDay(sunday)}T15:00:00Z` })
  await pastor('saveGathering', { name: 'Evening', startsAt: `${utcDay(next)}T01:30:00Z` })
  const who = { user: it.ids.pastor, church: it.church }
  expect(await as(who, (sql) => sql`select week from ai_attendance()`, aiDb)).toHaveLength(1)
})
