import { afterEach, beforeAll, expect, test, vi } from 'vitest'
import { z } from 'zod'
import type { Call } from '../src/api.ts'
import { app, at, days, find, makeChurch } from './helpers.ts'

let pastor: Call
let worker: Call
let ids: { pastor: string; visitation: string }
beforeAll(async () => {
  const church = await makeChurch()
  pastor = church.as.pastor
  worker = church.as.visitation
  ids = church.ids
})
afterEach(() => vi.unstubAllGlobals())

const book = async (name: string, startsAt: string, userId = ids.pastor) => {
  const { id } = await pastor('savePerson', { name, address: at('7 Feed St') })
  await pastor('assignVisit', { personId: id, userId, startsAt })
  return id
}

test('the private feed', async () => {
  await book('Feed; Person', '2030-05-20T18:00:00Z')
  const { feedUrl } = await pastor('getCalendar')
  const feed = await (await app.request(feedUrl)).text()
  expect(feed).toContain('SUMMARY:Visit Feed\\; Person\r\nLOCATION:7 Feed St\\, Dayton')
  expect(feed).toContain('DTSTART:20300520T180000Z')
  await pastor('resetCalendar')
  expect(await (await app.request(feedUrl)).text()).not.toContain('Feed')
})

/** Stands in for Google Calendar, and keeps the events it is given. */
function fakeGoogle() {
  const events = new Map<string, { summary: string; location?: string }>([
    ['old', { summary: 'A visit that was cancelled' }],
  ])
  let working = true
  vi.stubGlobal('fetch', async (url: string, { method = 'GET', body }: RequestInit) => {
    if (!working) return new Response('', { status: 500 })
    if (url.includes('oauth2')) return Response.json({ access_token: 'access', refresh_token: 'refresh' })
    const id = new URL(url).pathname.split('/events/')[1]
    if (method === 'GET') return Response.json({ items: [...events.keys()].map((key) => ({ id: key })) })
    if (id && !events.has(id)) return new Response('', { status: 404 })
    if (method === 'DELETE') {
      events.delete(id ?? '')
      return new Response(null, { status: 204 })
    }
    const event = z
      .object({ id: z.string(), summary: z.string(), location: z.string().optional() })
      .parse(JSON.parse(z.string().parse(body)))
    events.set(event.id, event)
    return Response.json(event)
  })
  return {
    titles: () => [...events.values()].map(({ summary }) => summary),
    places: () => [...events.values()].map(({ location }) => location),
    break: () => (working = false),
  }
}

/** Agrees on Google's page, and returns what Google sends back to the app. */
async function agree(call: Call, inApp = false) {
  const { googleUrl } = await call('getCalendar', { inApp })
  const state = new URL(googleUrl ?? '').searchParams.get('state') ?? ''
  const response = await app.request(`/calendar/google?${new URLSearchParams({ code: 'code', state })}`)
  const back = new URL(response.headers.get('location') ?? '', 'https://cards.example.com')
  return { back, code: back.searchParams.get('code') ?? '', state: back.searchParams.get('state') ?? '' }
}

test('Google Calendar follows the visits in the app', async () => {
  const google = fakeGoogle()
  await book('Gail', days(2))
  const { back, code, state } = await agree(pastor)
  expect(back.pathname).toBe('/settings')
  await expect(pastor('connectGoogle', { code, state: `${state}x` })).rejects.toThrow('403')
  await pastor('connectGoogle', { code, state })
  expect(await pastor('getCalendar')).toMatchObject({ google: true })
  await expect.poll(google.titles).toContain('Visit Gail')
  expect(google.titles()).not.toContain('A visit that was cancelled')

  await book('Hugh', days(3))
  await expect.poll(google.titles).toContain('Visit Hugh')
  const gail = (await pastor('listVisits')).find(({ name }) => name === 'Gail')
  await pastor('completeVisit', { id: gail?.id ?? '' })
  await expect.poll(google.titles).not.toContain('Visit Gail')
})

test("a pastor's changes reach the calendar of whoever is visiting", async () => {
  const google = fakeGoogle()
  const { code, state } = await agree(worker)
  await expect(pastor('connectGoogle', { code, state })).rejects.toThrow('Someone else asked for this')
  await worker('connectGoogle', { code, state })
  await book('Jo', days(2), ids.visitation)
  await expect.poll(google.titles).toEqual(['Visit Jo'])
  const visit = (await worker('listVisits')).find(({ name }) => name === 'Jo')
  await pastor('cancelVisit', { id: visit?.id ?? '' })
  await expect.poll(google.titles).toEqual([])
  const kim = await book('Kim', days(2), ids.visitation)
  await expect.poll(google.titles).toEqual(['Visit Kim'])
  await pastor('deletePerson', { id: kim })
  await expect.poll(google.titles).toEqual([])
})

test('the phone app is opened again after Google', async () => {
  expect((await agree(worker, true)).back.href).toMatch(/^churchcards:\/\/settings\?code=code&state=/)
})

test('choosing not to connect Google goes back to the settings', async () => {
  const response = await app.request('/calendar/google?error=access_denied&state=x')
  expect(response.headers.get('location')).toBe('/settings')
})

test('a visit is still saved when Google is down', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  fakeGoogle().break()
  await book('Ivy', days(4))
  await expect.poll(() => log.mock.calls).toEqual([[expect.stringContaining('Google answered 500')]])
  expect((await pastor('listVisits')).map(({ name }) => name)).toContain('Ivy')
})

test('a new name or a hidden address reaches the calendar', async () => {
  const google = fakeGoogle()
  const id = await book('Lee', days(2), ids.visitation)
  await expect.poll(google.titles).toContain('Visit Lee')
  await pastor('savePerson', { id, name: 'Leah' })
  await expect.poll(google.titles).toContain('Visit Leah')
  expect(google.places()).toContain('7 Feed St, Dayton')
  await pastor('savePerson', { id, addressHidden: true })
  await expect.poll(google.places).not.toContain('7 Feed St, Dayton')
})

test('someone who leaves keeps nothing in their calendar', async () => {
  const google = fakeGoogle()
  await book('Max', days(2), ids.visitation)
  await expect.poll(google.titles).toContain('Visit Max')
  const { email, name, roles } = find(await pastor('listStaff'), ({ id }) => id === ids.visitation)
  await pastor('setStaff', { email, name, roles: [] })
  await expect.poll(google.titles).toEqual([])
  await pastor('setStaff', { email, name, roles })
  await expect.poll(async () => (await worker('getCalendar')).google).toBe(false)
})
