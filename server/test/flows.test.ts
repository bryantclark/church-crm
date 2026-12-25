import { randomUUID } from 'node:crypto'
import { afterEach, beforeAll, expect, test, vi } from 'vitest'
import { shortest } from '../src/route.ts'
import { app, caller, makeChurch, post, signIn } from './helpers.ts'

const days = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString()
const at = (address: string) => ({ address, city: 'Dayton', state: 'OH', zip: '45402' })

let it: Awaited<ReturnType<typeof makeChurch>>
beforeAll(async () => {
  it = await makeChurch()
})
afterEach(() => vi.unstubAllGlobals())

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
  const [visit] = await it.as.visitation('listVisits')
  expect(visit.name).toBe('Mabel Stroud')
  await it.as.visitation('completeVisit', { id: visit.id })
  expect(await it.as.visitation('listPeople')).toEqual([])
  await pastor('snoozeAbsence', { personId: id, weeks: 4 })
  expect(await pastor('listAbsent')).toEqual([])
})

test('answers can be changed and cleared', async () => {
  const { pastor } = it.as
  const phone = (await pastor('listFields')).find((f: any) => f.name === 'Phone').id
  const { id } = await pastor('savePerson', { name: 'Cal', answers: { [phone]: '1' } })
  const value = async () => (await pastor('getPerson', { id })).answers.find((a: any) => a.id === phone).value
  await pastor('savePerson', { id, answers: { [phone]: '2' } })
  expect(await value()).toBe('2')
  await pastor('savePerson', { id, answers: { [phone]: '' } })
  expect(await value()).toBeNull()
})

test('routes and meeting places leave out hidden addresses', async () => {
  const { pastor } = it.as
  const ids: string[] = []
  for (const [i, lon] of [-84.19, -84.1, -84.18, -84.11].entries()) {
    const { id } = await pastor('savePerson', {
      name: `Stop ${i}`,
      address: at(`${i} Route St`),
      addressHidden: i === 3,
    })
    const { houses } = await pastor('getPerson', { id })
    await pastor('updateHouse', { id: houses[0].id, location: { lon, lat: 39.76 } })
    ids.push(id)
  }
  const route = await pastor('planRoute', { personIds: [...ids, ids[0]!] })
  expect(route.stops.map((s: any) => s.name)).toEqual(['Stop 0', 'Stop 2', 'Stop 1'])
  expect(route.missing).toMatchObject([{ name: 'Stop 3' }])
  expect(route.milesSaved).toBeGreaterThan(4)
  const [best] = await pastor('findMeetingPlace', { personIds: ids })
  expect(best.averageMiles).toBeLessThan(3)
  await pastor('savePerson', { id: ids[3], address: at('9 New St') })
  expect((await pastor('getPerson', { id: ids[3] })).houses).toMatchObject([{ address: '9 New St', hidden: true }])
})

test('asking the same visitor again keeps the time they booked', async () => {
  const { pastor } = it.as
  const { id } = await pastor('savePerson', { name: 'Booked' })
  const visit = { personId: id, userId: it.ids.visitation }
  await pastor('assignVisit', { ...visit, startsAt: '2030-01-08T19:00:00Z' })
  await pastor('assignVisit', visit)
  const { assignments } = await pastor('getPerson', { id })
  expect(assignments).toHaveLength(1)
  expect(Date.parse(assignments[0].startsAt)).toBe(Date.parse('2030-01-08T19:00:00Z'))
})

test('the shortest route matches trying every order', () => {
  const permute = <T>(list: T[]): T[][] =>
    list.length < 2 ? [list] : list.flatMap((x, i) => permute(list.toSpliced(i, 1)).map((r) => [x, ...r]))
  const length = (r: { lon: number; lat: number }[]) =>
    r
      .slice(1)
      .reduce((s, p, i) => s + Math.hypot((p.lon - r[i]!.lon) * Math.cos((39.7 * Math.PI) / 180), p.lat - r[i]!.lat), 0)
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  let total = 0,
    best = 0
  for (let n = 0; n < 40; n++) {
    const [start, ...rest] = Array.from({ length: 7 }, () => ({ lon: -84 + random() / 10, lat: 39.7 + random() / 10 }))
    total += length(shortest([start!, ...rest]))
    best += Math.min(...permute(rest).map((r) => length([start!, ...r])))
  }
  expect(total / best).toBeLessThan(1.05)
})

test('an outing: offline uploads, retries, a wrong house and do not return', async () => {
  const { pastor, outreach } = it.as
  const houses = []
  for (const n of [1, 2]) {
    const { id } = await pastor('savePerson', { name: `Home ${n}`, status: 'visitor', address: at(`${n} Walk St`) })
    houses.push((await pastor('getPerson', { id })).houses[0].id)
  }
  const [form] = await pastor('listForms')
  const outing = { name: 'Walk', formId: form.id, volunteerIds: [it.ids.outreach], houseIds: houses }
  const { id } = await pastor('saveOuting', { ...outing, startsAt: days(-0.1), endsAt: days(0.1) })
  const offline = await outreach('getOuting', { id })
  expect(offline.houses.map((h: any) => h.address)).toEqual(['1 Walk St', '2 Walk St'])
  expect(offline.questions).toHaveLength(3)
  expect(JSON.stringify(offline)).not.toContain('Home')

  const visit = { id: randomUUID(), houseId: houses[0], visitedAt: days(0), result: null, answers: {} }
  const send = (changes: object) => outreach('uploadVisits', { outingId: id, visits: [{ ...visit, ...changes }] })
  await send({})
  await send({})
  const flags = async (who: typeof pastor) => (await who('getOuting', { id })).houses.map((h: any) => h.visited)
  expect([await flags(outreach), await flags(pastor)]).toEqual([
    [false, false],
    [true, false],
  ])
  // Moved next door, then the first house marked again, all in one upload with the new visit first.
  const again = { ...visit, id: randomUUID() }
  await outreach('uploadVisits', { outingId: id, visits: [again, { ...visit, houseId: houses[1] }] })
  expect(await flags(pastor)).toEqual([true, true])
  await outreach('removeVisit', { id: again.id })
  await pastor('saveOuting', { ...outing, id, startsAt: days(-1), endsAt: days(-0.5) })
  await expect(outreach('getOuting', { id })).resolves.toMatchObject({ houses: [], visits: [] })
  await send({ houseId: houses[1], result: 'do_not_return', answers: { [offline.questions[0].id]: 'Yes' } })
  const seen = await pastor('getOuting', { id })
  expect(seen.visits).toMatchObject([
    { houseId: houses[1], result: 'do_not_return', answers: { [offline.questions[0].id]: 'Yes' } },
  ])
  expect(seen.houses[1].doNotVisit).toBe(true)
  await send({ houseId: houses[1], result: 'talked' })
  expect((await pastor('getOuting', { id })).houses[1].doNotVisit).toBe(false)
})

test('real addresses fill in map points and outing areas', async () => {
  const { pastor, outreach } = it.as
  expect(await pastor('searchAddresses', { text: '1 point' })).toMatchObject([{ address: '1 Point St', zip: '45402' }])
  const { id } = await pastor('savePerson', { name: 'Pam', address: at('1 Point St') })
  const outline = [
    [-83.0005, 38.9],
    [-83.0025, 38.9],
    [-83.0025, 39.1],
    [-83.0005, 39.1],
  ].map(([lon, lat]) => ({ lon, lat }))
  const houses = await pastor('housesInside', { outline })
  expect(houses.map((h: any) => h.address)).toEqual(['1 Point St', '2 Point St'])
  expect((await pastor('getPerson', { id })).houses[0].id).toBe(houses[0].id)
  await expect(outreach('housesInside', { outline })).rejects.toThrow('403')
})

test('a pastor can view as another role, and nobody else can', async () => {
  const { id } = await it.as.pastor('savePerson', { name: 'Seen By Pastor' })
  const as = (viewAs: string) => caller(it.pastor.token, it.church, viewAs)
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
  const email = (await pastor('listFields')).find((f: any) => f.name === 'Email').id
  await pastor('importPeople', {
    rows: [{ name: 'Ira Import', address: at('5 Import Rd'), answers: { [email]: 'ira@example.com' } }],
  })
  await expect(
    pastor('importPeople', { rows: [{ name: 'Half Done' }, { name: 'Bad', answers: { [randomUUID()]: 'x' } }] }),
  ).rejects.toThrow()
  const everything = JSON.stringify(await pastor('exportAll'))
  expect(everything).toContain('ira@example.com')
  expect(everything).not.toContain('Half Done')
  expect((await pastor('listLog')).map((row: any) => row.action)).toEqual(
    expect.arrayContaining(['import', 'export', 'open']),
  )
})

test('calendar feed', async () => {
  const { pastor } = it.as
  const { id } = await pastor('savePerson', { name: 'Feed; Person', address: at('7 Feed St') })
  await pastor('assignVisit', { personId: id, userId: it.ids.pastor, startsAt: '2030-05-20T18:00:00Z' })
  const { feedUrl } = await pastor('getCalendar')
  const feed = await (await app.request(feedUrl)).text()
  expect(feed).toContain('SUMMARY:Visit Feed\\; Person\r\nLOCATION:7 Feed St\\, Dayton')
  expect(feed).toContain('DTSTART:20300520T180000Z')
  await pastor('resetCalendar')
  expect(await (await app.request(feedUrl)).text()).not.toContain('Feed')
})
