import { randomUUID } from 'node:crypto'
import { beforeAll, expect, test } from 'vitest'
import type { Role } from '../src/actions/church.ts'
import type { Call, Input } from '../src/api.ts'
import { at, caller, days, fieldNamed, find, homeOf, makeChurch, post, signIn } from './helpers.ts'

type Upload = Input<'uploadVisits'>['visits'][number]

let it: Awaited<ReturnType<typeof makeChurch>>
beforeAll(async () => {
  it = await makeChurch()
})

test('signing in needs the right code, and requests need a token', async () => {
  await post('/api/auth/email-otp/send-verification-otp', { email: 'wrong@example.com', type: 'sign-in' })
  expect((await post('/api/auth/sign-in/email-otp', { email: 'wrong@example.com', otp: '000000' })).ok).toBe(false)
  expect((await post('/api/churches')).status).toBe(401)
  const { cookie } = await signIn('cookie@example.com')
  expect((await post('/api/churches', undefined, { cookie })).status).toBe(401)
})

test('a stranger sees nothing in a church they name', async () => {
  const { token } = await signIn('stranger@example.com')
  const stranger = caller(token, it.church)
  expect(await stranger('churches')).toEqual([])
  expect(await stranger('listPeople')).toEqual([])
  await expect(stranger('getChurch')).rejects.toThrow('403')
})

test('attendance, falling away and follow up', async () => {
  const { pastor, attendance } = it.as
  const { id } = await pastor('savePerson', { name: 'Mabel Stroud', status: 'member', answers: {} })
  for (const week of [5, 6, 7]) {
    const gathering = await pastor('saveGathering', { name: 'Sunday', startsAt: days(-7 * week) })
    await pastor('markAttendance', { gatheringId: gathering.id, personId: id, present: true })
  }
  const today = await pastor('saveGathering', { name: 'Sunday', startsAt: days(0) })
  await attendance('addVisitor', { gatheringId: today.id, personId: randomUUID(), name: 'Rita Vance' })
  expect(await attendance('getRoster', { gatheringId: today.id })).toMatchObject([
    { name: 'Mabel Stroud', present: false, usual: true },
    { name: 'Rita Vance', present: true, usual: false },
  ])

  expect(await pastor('listAbsent')).toMatchObject([
    { name: 'Mabel Stroud', weeksAway: 5, weeksPresent: 3, visitors: [] },
  ])
  const card = await pastor('getPerson', { id })
  expect(card.weeks.filter(Boolean)).toHaveLength(3)
  await pastor('assignVisit', { personId: id, userId: it.ids.visitation })
  const visit = find(await it.as.visitation('listVisits'))
  expect(visit.name).toBe('Mabel Stroud')
  await attendance('completeVisit', { id: visit.id })
  expect(await it.as.visitation('listVisits')).toHaveLength(1)
  await it.as.visitation('completeVisit', { id: visit.id })
  expect(await it.as.visitation('listPeople')).toEqual([])
  await pastor('snoozeAbsence', { personId: id, weeks: 4 })
  expect(await pastor('listAbsent')).toEqual([])
})

test('answers can be changed and cleared', async () => {
  const { pastor } = it.as
  const phone = await fieldNamed(pastor, 'Phone')
  const { id } = await pastor('savePerson', { name: 'Cal', answers: { [phone]: '1' } })
  const value = async () => find((await pastor('getPerson', { id })).answers, (answer) => answer.id === phone).value
  await pastor('savePerson', { id, answers: { [phone]: '2' } })
  expect(await value()).toBe('2')
  await pastor('savePerson', { id, answers: { [phone]: '' } })
  expect(await value()).toBeNull()
})

test('routes and meeting places leave out hidden addresses', async () => {
  const { pastor } = it.as
  const ids: string[] = []
  let hidden = ''
  for (const [i, lon] of [-84.19, -84.1, -84.18, -84.11].entries()) {
    const { id } = await pastor('savePerson', {
      name: `Stop ${i}`,
      address: at(`${i} Route St`),
      addressHidden: i === 3,
    })
    await pastor('updateHouse', { id: await homeOf(pastor, id), location: { lon, lat: 39.76 } })
    ids.push(id)
    hidden = id
  }
  const route = await pastor('planRoute', { personIds: [...ids, ...ids] })
  expect(route.stops.map((s) => s.name)).toEqual(['Stop 0', 'Stop 2', 'Stop 1'])
  expect(route.missing).toMatchObject([{ name: 'Stop 3' }])
  expect(route.milesSaved).toBeGreaterThan(4)
  const best = find(await pastor('findMeetingPlace', { personIds: ids }))
  expect(best.averageMiles).toBeLessThan(3)
  await pastor('savePerson', { id: hidden, address: at('9 New St') })
  expect((await pastor('getPerson', { id: hidden })).houses).toMatchObject([{ address: '9 New St', hidden: true }])
})

test('asking the same visitor again keeps the time they booked', async () => {
  const { pastor } = it.as
  const { id } = await pastor('savePerson', { name: 'Booked' })
  const visit = { personId: id, userId: it.ids.visitation }
  await pastor('assignVisit', { ...visit, startsAt: '2030-01-08T19:00:00Z' })
  await pastor('assignVisit', visit)
  const { assignments } = await pastor('getPerson', { id })
  expect(assignments.map(({ startsAt }) => Date.parse(startsAt ?? ''))).toEqual([Date.parse('2030-01-08T19:00:00Z')])
})

test('an outing: offline uploads, retries, a wrong house and do not return', async () => {
  const { pastor, outreach } = it.as
  const addHome = async (address: string) =>
    homeOf(pastor, (await pastor('savePerson', { name: 'Home', address: at(address) })).id)
  const first = await addHome('1 Walk St')
  const second = await addHome('2 Walk St')
  const form = find(await pastor('listForms'))
  const outing = { name: 'Walk', formId: form.id, volunteerIds: [it.ids.outreach], houseIds: [first, second] }
  const { id } = await pastor('saveOuting', { ...outing, startsAt: days(-0.1), endsAt: days(0.1) })
  const offline = await outreach('getOuting', { id })
  expect(offline.houses.map((h) => h.address)).toEqual(['1 Walk St', '2 Walk St'])
  expect(offline.questions).toHaveLength(3)
  expect(JSON.stringify(offline)).not.toContain('Home')

  const visit = { id: randomUUID(), houseId: first, visitedAt: days(0), result: null, answers: {} } satisfies Upload
  const question = find(offline.questions).id
  const send = (changes: Partial<Upload>) =>
    outreach('uploadVisits', { outingId: id, visits: [{ ...visit, ...changes }] })
  await send({})
  await send({})
  const flags = async (who: Call) => (await who('getOuting', { id })).houses.map((h) => h.visited)
  expect([await flags(outreach), await flags(pastor)]).toEqual([
    [false, false],
    [true, false],
  ])
  // Moved next door, then the first house marked again, all in one upload with the new visit first.
  const again = { ...visit, id: randomUUID() }
  await outreach('uploadVisits', { outingId: id, visits: [again, { ...visit, houseId: second }] })
  expect(await flags(pastor)).toEqual([true, true])
  await outreach('removeVisit', { id: again.id })
  await pastor('saveOuting', { ...outing, id, startsAt: days(-1), endsAt: days(-0.5) })
  await expect(outreach('getOuting', { id })).resolves.toMatchObject({ houses: [], visits: [] })
  await send({ houseId: second, result: 'do_not_return', answers: { [question]: 'Yes' } })
  const seen = await pastor('getOuting', { id })
  expect(seen.visits).toMatchObject([{ houseId: second, result: 'do_not_return', answers: { [question]: 'Yes' } }])
  const barred = async () => (await pastor('getOuting', { id })).houses.map((house) => house.doNotVisit)
  expect(await barred()).toEqual([false, true])
  await send({ houseId: second, result: 'talked' })
  expect(await barred()).toEqual([false, false])
})

test('real addresses fill in map points and outing areas', async () => {
  const { pastor, outreach } = it.as
  expect(await pastor('searchAddresses', { text: '1 point' })).toMatchObject([{ address: '1 Point St', zip: '45402' }])
  const { id } = await pastor('savePerson', { name: 'Pam', address: at('1 Point St') })
  const outline = [
    { lon: -83.0005, lat: 38.9 },
    { lon: -83.0025, lat: 38.9 },
    { lon: -83.0025, lat: 39.1 },
    { lon: -83.0005, lat: 39.1 },
  ]
  const houses = await pastor('housesInside', { outline })
  expect(houses.map((h) => h.address)).toEqual(['1 Point St', '2 Point St'])
  expect(await homeOf(pastor, id)).toBe(find(houses).id)
  await expect(outreach('housesInside', { outline })).rejects.toThrow('403')
})

test('a pastor can view as another role, and nobody else can', async () => {
  const { id } = await it.as.pastor('savePerson', { name: 'Seen By Pastor' })
  const as = (viewAs: Role) => caller(it.pastor.token, it.church, viewAs)
  expect(await as('attendance')('listPeople')).toEqual([])
  await expect(as('visitation')('getPerson', { id })).rejects.toThrow('403')
  await expect(as('admin')('exportAll')).rejects.toThrow('403')
  const { token } = await signIn('outsider@example.com')
  await it.as.pastor('setStaff', { email: 'outsider@example.com', name: 'O', roles: ['outreach'] })
  expect(await caller(token, it.church, 'pastor')('listPeople')).toEqual([])
  expect((await post('/api/saveHouse', {}, { authorization: `Bearer ${token}` })).status).toBe(404)
})

test('import, export and the log', async () => {
  const { pastor } = it.as
  const email = await fieldNamed(pastor, 'Email')
  await pastor('importPeople', {
    rows: [{ name: 'Ira Import', address: at('5 Import Rd'), answers: { [email]: 'ira@example.com' } }],
  })
  await expect(
    pastor('importPeople', { rows: [{ name: 'Half Done' }, { name: 'Bad', answers: { [randomUUID()]: 'x' } }] }),
  ).rejects.toThrow('403')
  const everything = JSON.stringify(await pastor('exportAll'))
  expect(everything).toContain('ira@example.com')
  expect(everything).not.toContain('Half Done')
  expect((await pastor('listLog')).map((row) => row.action)).toEqual(
    expect.arrayContaining(['import', 'export', 'open']),
  )
})
