import { createHmac, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { Refused } from './action.ts'
import { appDb, as, type Who } from './db.ts'
import { env } from './env.ts'

type Event = { id: string; church: string; name: string | null; address: string | null; startsAt: Date }

const minutes = 45
const title = (event: Event) => `Visit ${event.name ?? event.address ?? 'someone new'}`
const end = (event: Event) => new Date(event.startsAt.getTime() + minutes * 60_000)

const googleId = (event: Event) => event.id.replaceAll('-', '')

const events = (token: string) => appDb<Event[]>`select * from calendar_feed(${token})`

// Private feed for Apple and Outlook ---------------------------------------------------------------

const stamp = (date: Date) => date.toISOString().replaceAll(/[-:]|\.\d+/g, '')
const escape = (text: string) => text.replaceAll(/[\\;,]/g, '\\$&').replaceAll(/\r?\n/g, '\\n')
/** The format allows 75 bytes a line. */
const fold = (line: string) => line.replaceAll(/.{60}(?=.)/gu, '$&\r\n ')

export async function feed(token: string) {
  const lines = (await events(token)).flatMap((event) => [
    'BEGIN:VEVENT',
    `UID:${event.id}@church-cards`,
    `DTSTAMP:${stamp(new Date())}`,
    `DTSTART:${stamp(event.startsAt)}`,
    `DTEND:${stamp(end(event))}`,
    `SUMMARY:${escape(title(event))}`,
    ...(event.address ? [`LOCATION:${escape(event.address)}`] : []),
    'END:VEVENT',
  ])
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Church Cards//EN',
    'X-WR-CALNAME:Church visits',
    ...lines,
    'END:VCALENDAR',
    '',
  ]
    .map(fold)
    .join('\r\n')
}

// Direct connection to Google ----------------------------------------------------------------------

const redirectUri = `${env.URL}/calendar/google`
const sign = (text: string) => createHmac('sha256', env.SECRET).update(text).digest('base64url')

const request = z.object({ user: z.string(), church: z.string(), inApp: z.boolean(), expires: z.number() })

/** Where to send someone to connect their Google Calendar, or null when this server has no Google key. */
export function googleUrl({ user, church }: Who, inApp: boolean) {
  if (!env.GOOGLE_CLIENT_ID) return null
  const state = Buffer.from(JSON.stringify({ user, church, inApp, expires: Date.now() + 600_000 })).toString(
    'base64url',
  )
  return `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'https://www.googleapis.com/auth/calendar.events',
    access_type: 'offline',
    prompt: 'consent',
    state: `${state}.${sign(state)}`,
  })}`
}

function readState(signedState: string) {
  const [state = '', signature = ''] = signedState.split('.')
  const expected = Buffer.from(sign(state))
  const given = Buffer.from(signature)
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) throw new Refused('Bad state')
  return request.parse(JSON.parse(Buffer.from(state, 'base64url').toString()))
}

/** Google sends people here in a browser. This takes them back to the app, which knows who they are. */
export function backToApp(code: string, state: string) {
  const { inApp } = readState(state)
  return `${inApp ? 'churchcards://' : '/'}settings?${new URLSearchParams({ code, state })}`
}

/** Refuses unless the same person asked, so nobody can be tricked into connecting their calendar to someone else. */
export async function googleRefreshToken(code: string, state: string, who: Who) {
  const { user, church, expires } = readState(state)
  if (user !== who.user || church !== who.church) {
    throw new Refused('Someone else asked for this. Connect Google again.')
  }
  if (expires < Date.now()) throw new Refused('That took too long. Connect Google again.')
  const { refresh_token: token } = await googleToken({
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri,
  })
  if (!token) throw new Error('Google sent no refresh token')
  return token
}

/** Google's answer, or null when there is none, such as for an event that was already deleted. */
async function google(url: string, init: RequestInit): Promise<unknown> {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(10_000) })
  if ([204, 404, 410].includes(response.status)) return null
  if (!response.ok) throw new Error(`Google answered ${response.status}`)
  return response.json()
}

const tokens = z.object({ access_token: z.string(), refresh_token: z.string().optional() })
const eventList = z.object({ items: z.array(z.object({ id: z.string() })) })

async function googleToken(body: Record<string, string>) {
  const { GOOGLE_CLIENT_ID = '', GOOGLE_CLIENT_SECRET = '' } = env
  const client = { client_id: GOOGLE_CLIENT_ID, client_secret: GOOGLE_CLIENT_SECRET }
  const init = { method: 'POST', body: new URLSearchParams({ ...client, ...body }) }
  return tokens.parse(await google('https://oauth2.googleapis.com/token', init))
}

/** For visits that changed: brings the calendars of the people making them up to date. */
export const syncCalendars = ({ church }: Who, visits: readonly { userId: string }[]) =>
  Promise.all([...new Set(visits.map(({ userId }) => userId))].map((user) => syncCalendar({ user, church })))

/** Makes the user's upcoming visits in Google Calendar match the app. */
export async function syncCalendar(who: Who) {
  const [link] = await as(
    who,
    (sql) => sql<{ token: string; googleRefreshToken: string | null }[]>`
    select token, google_refresh_token from calendar`,
  )
  if (!link?.googleRefreshToken) return
  const { access_token: token } = await googleToken({
    grant_type: 'refresh_token',
    refresh_token: link.googleRefreshToken,
  })
  const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' }
  const calendar = 'https://www.googleapis.com/calendar/v3/calendars/primary/events'
  const now = new Date()
  const tag = `${who.church} ${who.user}`
  const wanted = (await events(link.token)).filter((event) => end(event) > now)

  const query = { privateExtendedProperty: `churchCards=${tag}`, timeMin: now.toISOString(), maxResults: '2500' }
  const { items } = eventList.parse(await google(`${calendar}?${new URLSearchParams(query)}`, { headers }))
  const gone = items.filter(({ id }) => !wanted.some((event) => googleId(event) === id))
  await Promise.all(gone.map(({ id }) => google(`${calendar}/${id}`, { method: 'DELETE', headers })))
  for (const event of wanted) {
    const body = JSON.stringify({
      id: googleId(event),
      status: 'confirmed',
      summary: title(event),
      location: event.address ?? undefined,
      start: { dateTime: event.startsAt.toISOString() },
      end: { dateTime: end(event).toISOString() },
      extendedProperties: { private: { churchCards: tag } },
    })
    const updated = await google(`${calendar}/${googleId(event)}`, { method: 'PUT', headers, body })
    if (!updated) await google(calendar, { method: 'POST', headers, body })
  }
}
