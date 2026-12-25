import { afterEach, beforeAll, expect, test, vi } from 'vitest'
import { z } from 'zod'
import type { Call } from '../src/api.ts'
import { app, at, days, makeChurch } from './helpers.ts'

let pastor: Call
let me: string
beforeAll(async () => {
  const church = await makeChurch()
  pastor = church.as.pastor
  me = church.ids.pastor
})
afterEach(() => vi.unstubAllGlobals())

const book = async (name: string, startsAt: string) => {
  const { id } = await pastor('savePerson', { name, address: at('7 Feed St') })
  await pastor('assignVisit', { personId: id, userId: me, startsAt })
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
  const events = new Map<string, { summary: string }>([['old', { summary: 'A visit that was cancelled' }]])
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
    const event = z.object({ id: z.string(), summary: z.string() }).parse(JSON.parse(z.string().parse(body)))
    events.set(event.id, event)
    return Response.json(event)
  })
  return { titles: () => [...events.values()].map(({ summary }) => summary), break: () => (working = false) }
}

/** Google sends the user back here after they agree. */
const finish = (state: string) => app.request(`/calendar/google?${new URLSearchParams({ code: 'code', state })}`)

test('Google Calendar follows the visits in the app', async () => {
  const google = fakeGoogle()
  await book('Gail', days(2))
  const { googleUrl } = await pastor('getCalendar')
  const state = new URL(googleUrl ?? '').searchParams.get('state') ?? ''

  expect((await finish(`${state}x`)).status).toBe(403)
  expect((await finish(state)).headers.get('location')).toBe('/settings')
  expect(await pastor('getCalendar')).toMatchObject({ google: true })
  expect(google.titles()).toEqual(expect.arrayContaining(['Visit Gail']))
  expect(google.titles()).not.toContain('A visit that was cancelled')

  await book('Hugh', days(3))
  await expect.poll(google.titles).toContain('Visit Hugh')
  const gail = (await pastor('listVisits')).find(({ name }) => name === 'Gail')
  await pastor('completeVisit', { id: gail?.id ?? '' })
  await expect.poll(google.titles).not.toContain('Visit Gail')
})

test('a visit is still saved when Google is down', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  fakeGoogle().break()
  await book('Ivy', days(4))
  await expect.poll(() => log.mock.calls).toEqual([[expect.stringContaining('Google answered 500')]])
  expect((await pastor('listVisits')).map(({ name }) => name)).toContain('Ivy')
})
