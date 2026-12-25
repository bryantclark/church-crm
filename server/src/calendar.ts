import { createHmac, timingSafeEqual } from 'node:crypto'
import { appDb, as, type Who } from './db.ts'
import { env } from './env.ts'

type Event = { id: string; church: string; name: string | null; address: string | null; startsAt: Date }

const minutes = 45
const title = (event: Event) => `Visit ${event.name ?? event.address ?? 'someone new'}`
const end = (event: Event) => new Date(+event.startsAt + minutes * 60_000)

const events = (token: string) => appDb<Event[]>`select * from calendar_feed(${token})`

// Private feed for Apple and Outlook ---------------------------------------------------------------

const stamp = (date: Date) => date.toISOString().replace(/[-:]|\.\d+/g, '')
const escape = (text: string) => text.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n')
/** The format allows 75 bytes a line. */
const fold = (line: string) => line.replace(/.{60}(?=.)/gu, '$&\r\n ')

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

export function googleUrl(who: Who) {
  const state = Buffer.from(JSON.stringify({ ...who, expires: Date.now() + 600_000 })).toString('base64url')
  return `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID!,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'https://www.googleapis.com/auth/calendar.events',
    access_type: 'offline',
    prompt: 'consent',
    state: `${state}.${sign(state)}`,
  })}`
}

export async function finishGoogle(code: string, signedState: string) {
  const [state = '', signature = ''] = signedState.split('.')
  const expected = Buffer.from(sign(state))
  const given = Buffer.from(signature)
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) throw new Error('Bad state')
  const { expires, ...who } = JSON.parse(Buffer.from(state, 'base64url').toString()) as Who & { expires: number }
  if (expires < Date.now()) throw new Error('Expired')
  const { refresh_token } = await googleToken({ grant_type: 'authorization_code', code, redirect_uri: redirectUri })
  await as(
    who,
    (sql) => sql`insert into calendar ${sql({ googleRefreshToken: refresh_token! })}
    on conflict (church_id, user_id) do update set google_refresh_token = excluded.google_refresh_token`,
  )
  await syncCalendar(who)
}

async function google<T>(url: string, init: RequestInit): Promise<T | undefined> {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(10_000) })
  if (!response.ok && response.status !== 404 && response.status !== 410)
    throw new Error(`Google answered ${response.status}`)
  return response.ok && response.status !== 204 ? ((await response.json()) as T) : undefined
}

const googleToken = async (body: Record<string, string>) =>
  (await google<{ access_token: string; refresh_token?: string }>('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID!, client_secret: env.GOOGLE_CLIENT_SECRET!, ...body }),
  }))!

/** Makes the user's upcoming visits in Google Calendar match the app. */
export async function syncCalendar(who: Who) {
  const [link] = await as(
    who,
    (sql) => sql<{ token: string; googleRefreshToken: string | null }[]>`
    select token, google_refresh_token from calendar`,
  )
  if (!link?.googleRefreshToken) return
  const { access_token } = await googleToken({ grant_type: 'refresh_token', refresh_token: link.googleRefreshToken })
  const headers = { authorization: `Bearer ${access_token}`, 'content-type': 'application/json' }
  const calendar = 'https://www.googleapis.com/calendar/v3/calendars/primary/events'
  const now = new Date()
  const wanted = (await events(link.token))
    .filter((event) => event.startsAt > now)
    .map((event) => ({ ...event, googleId: event.id.replaceAll('-', '') }))
  const current = await google<{ items: { id: string }[] }>(
    `${calendar}?${new URLSearchParams({ privateExtendedProperty: `churchCards=${who.church}`, timeMin: now.toISOString(), maxResults: '2500' })}`,
    { headers },
  )
  const gone = current!.items.filter(({ id }) => !wanted.some((event) => event.googleId === id))
  await Promise.all(gone.map(({ id }) => google(`${calendar}/${id}`, { method: 'DELETE', headers })))
  for (const event of wanted) {
    const body = JSON.stringify({
      id: event.googleId,
      status: 'confirmed',
      summary: title(event),
      location: event.address ?? undefined,
      start: { dateTime: event.startsAt.toISOString() },
      end: { dateTime: end(event).toISOString() },
      extendedProperties: { private: { churchCards: who.church } },
    })
    const updated = await google(`${calendar}/${event.googleId}`, { method: 'PUT', headers, body })
    if (!updated) await google(calendar, { method: 'POST', headers, body })
  }
}
