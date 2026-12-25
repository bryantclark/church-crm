import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { beforeAll, describe, expect, test } from 'vitest'
import { z } from 'zod'
import { aiDb, app, at, caller, claude, days, fieldNamed, find, homeOf, makeChurch, post, signIn } from './helpers.ts'

const origin = 'http://localhost:3000'

/** Goes through the same steps as a real assistant: sign in, consent, swap the code for a token. */
async function connect(cookie: string) {
  const {
    client_id,
    redirect_uris: [redirect_uri = ''],
  } = claude
  const verifier = randomBytes(32).toString('base64url')
  const authorize = await app.request(
    `${origin}/api/auth/oauth2/authorize?${new URLSearchParams({
      client_id,
      redirect_uri,
      response_type: 'code',
      scope: 'openid offline_access',
      state: 's',
      resource: `${origin}/mcp`,
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: 'S256',
    })}`,
    { headers: { cookie } },
  )
  const consent = new URL(authorize.headers.get('location') ?? '', origin)
  expect(consent.pathname).toBe('/connect')
  const accepted = await post(
    '/api/auth/oauth2/consent',
    { accept: true, oauth_query: consent.search.slice(1) },
    { cookie },
  )
  const { url } = z.object({ url: z.string() }).parse(await accepted.json())
  const response = await swap({
    grant_type: 'authorization_code',
    code: new URL(url).searchParams.get('code') ?? '',
    redirect_uri,
    code_verifier: verifier,
  })
  return z.object({ access_token: z.string(), refresh_token: z.string() }).parse(await response.json())
}

const swap = (proof: Record<string, string>) =>
  app.request(`${origin}/api/auth/oauth2/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: claude.client_id, resource: `${origin}/mcp`, ...proof }),
  })

const refresh = async (key: string) => {
  const response = await swap({ grant_type: 'refresh_token', refresh_token: key })
  return z.object({ refresh_token: z.string().optional() }).parse(await response.json()).refresh_token
}

/** Everything any assistant is sent, so the leak test can search all of it. */
const received: string[] = []

type Page = { url: string }
type Answers = {
  list_people: { ticket: string; weeksAway: number; recent: string; before: string; handled: boolean }[]
  travel_times: { fromTicket: string; toTicket: string; minutes: number }[]
  attendance_totals: { week: string; people: number | null }[]
  list_surveys: { id: string; name: string; questions: unknown[] }[]
  save_survey: Page
  show_people: Page
  suggest: Page
  book_visits: Page
}

async function assistant(token: string) {
  const client = new Client({ name: 'test', version: '1' })
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${origin}/mcp`), {
      requestInit: { headers: { authorization: `Bearer ${token}` } },
      fetch: async (url, init) => {
        const response = await app.request(String(url), init)
        received.push(await response.clone().text())
        return response
      },
    }),
  )
  /** The answer as data. Tools that open a page answer with its address. */
  const call = async <K extends keyof Answers>(name: K, args: Record<string, unknown> = {}): Promise<Answers[K]> => {
    const { content, structuredContent, isError } = await client.callTool({ name, arguments: args })
    const [answer] = z.array(z.object({ text: z.string() })).parse(content)
    if (isError) throw new Error(answer?.text)
    return (structuredContent ?? JSON.parse(answer?.text ?? '')) as Answers[K]
  }
  return { client, call }
}

const members = [
  { name: 'Mabel Stroud', address: '424 Birch St', phone: '555-0126', lon: -84.19 },
  { name: 'Harold Bright', address: '524 Alder St', phone: '555-0102', lon: -84.05 },
  { name: 'Nora Whitfield', address: '77 Secret Ln', phone: '555-0177', lon: -84.12, hidden: true },
]
const secrets = [
  ...members.flatMap(({ name, address, phone }) => [name, ...name.split(' '), address, phone]),
  'Hip surgery',
  'Whitfield family funeral',
  'Dayton',
  '45402',
  '84.19',
]

let it: Awaited<ReturnType<typeof makeChurch>>
let ids: string[]
let token: string

beforeAll(async () => {
  it = await makeChurch()
  const { pastor } = it.as
  const phoneField = await fieldNamed(pastor, 'Phone')
  ids = []
  for (const { name, address, phone, lon, hidden } of members) {
    const { id } = await pastor('savePerson', {
      name,
      status: 'member',
      answers: { [phoneField]: phone },
      addressHidden: hidden,
      address: at(address),
    })
    await pastor('updateHouse', { id: await homeOf(pastor, id), location: { lon, lat: 39.76 } })
    ids.push(id)
  }
  await pastor('addNote', { personId: find(ids), body: 'Hip surgery in April' })
  for (let week = 1; week <= 26; week++) {
    const { id } = await pastor('saveGathering', {
      name: week === 4 ? 'Whitfield family funeral' : 'Sunday',
      startsAt: days(-7 * week),
    })
    // Mabel comes every week until lately, then about half. Harold stopped 5 weeks ago. Nora always comes.
    const here = [week > 13 || week % 2 === 0, week > 5, true]
    for (const [i, personId] of ids.entries()) {
      if (here[i]) await pastor('markAttendance', { gatheringId: id, personId, present: true })
    }
  }
  token = (await connect(it.pastor.cookie)).access_token
})

test('needs a token, and a church that allows assistants', async () => {
  expect((await app.request(`${origin}/mcp`, { method: 'POST', body: '{}' })).status).toBe(401)
  await expect(assistant(token)).rejects.toThrow('turn on assistants')
  await it.as.pastor('allowAssistants', { allow: true })
  const { client } = await assistant(token)
  expect((await client.listTools()).tools.map((t) => t.name).toSorted()).toEqual([
    'attendance_totals',
    'book_visits',
    'list_people',
    'list_surveys',
    'save_survey',
    'show_people',
    'suggest',
    'travel_times',
  ])
})

test('users cannot register connected apps by hand', async () => {
  const body = { redirect_uris: ['https://evil.example/callback'], token_endpoint_auth_method: 'none' }
  for (const path of ['register', 'create-client']) {
    expect((await post(`/api/auth/oauth2/${path}`, body, { cookie: it.pastor.cookie })).ok).toBe(false)
  }
})

test('a session token for the app does not work here', async () => {
  await expect(assistant(it.pastor.token)).rejects.toThrow('no token payload')
})

describe('with assistants on', () => {
  test('spots who is slipping and books a visit without a name', async () => {
    const { call } = await assistant(token)
    const slipping = await call('list_people', { slippingOnly: true })
    expect(slipping).toHaveLength(2)
    const mabel = find(slipping, (person) => person.weeksAway < 4)
    expect(mabel).toMatchObject({ recent: 'about half', before: 'most weeks', handled: false })
    const away = find(await call('list_people', { minWeeksAway: 4 }))
    expect(away.weeksAway).toBeGreaterThan(3)

    const everyone = (await call('list_people')).map((p) => p.ticket)
    expect(everyone).toHaveLength(3)
    const times = await call('travel_times', { tickets: everyone })
    expect(times.map(({ minutes }) => minutes % 5)).toEqual([0])

    const booked = await call('book_visits', {
      visits: [{ ticket: mabel.ticket, startsAt: '2030-05-20T14:00:00-04:00' }],
    })
    expect(booked.url).toBe(`${origin}/visits`)
    expect(await it.as.pastor('listVisits')).toMatchObject([
      { name: 'Mabel Stroud', startsAt: '2030-05-20T18:00:00.000Z' },
    ])
    expect((await call('list_people')).map((p) => p.ticket)).not.toContain(mabel.ticket)
  })

  test('suggestions wait for the user, who sees the names', async () => {
    const { call } = await assistant(token)
    const { ticket } = find(await call('list_people', { minWeeksAway: 4 }))
    const { url } = await call('suggest', {
      action: 'visit',
      tickets: [ticket],
      reason: 'Stopped coming five weeks ago',
    })
    const batchId = url.split('/').at(-1)
    const suggestion = find(await it.as.pastor('listSuggestions'))
    expect(suggestion).toMatchObject({ batchId, action: 'visit', people: [{ name: 'Harold Bright' }] })
    expect(await it.as.admin('listSuggestions')).toEqual([])
    await it.as.pastor('settleSuggestions', { ids: suggestion.people.map((p) => p.id) })
    expect(await it.as.pastor('listSuggestions')).toEqual([])

    const shown = await call('show_people', { tickets: [ticket] })
    expect(await it.as.pastor('listSuggestions')).toEqual([])
    expect(await it.as.pastor('listSuggestions', { batchId: shown.url.split('/').at(-1) })).toMatchObject([
      { action: 'look' },
    ])
  })

  test('writes a survey volunteers can fill in', async () => {
    const { call } = await assistant(token)
    const looking = { question: 'Looking for a church?', type: 'choice', choices: ['Yes', 'No'] }
    const { url } = await call('save_survey', {
      name: 'Spring walk',
      questions: [looking, { question: 'How can we pray?', type: 'long_text' }],
    })
    const id = url.split('=').at(-1)
    const survey = async () => find(await call('list_surveys'), (one) => one.id === id)
    expect(await survey()).toMatchObject({
      name: 'Spring walk',
      questions: [looking, { question: 'How can we pray?' }],
    })
    expect(find(await it.as.pastor('listForms'), (one) => one.id === id).fieldIds).toHaveLength(2)

    await call('save_survey', { id, name: 'Summer walk', questions: [looking] })
    expect(await survey()).toMatchObject({ name: 'Summer walk', questions: [looking] })
    await expect(call('save_survey', { name: 'X', questions: [{ ...looking, choices: [] }] })).rejects.toThrow(
      'Give choices',
    )
    await expect(
      call('save_survey', { name: 'X', questions: [{ question: looking.question, type: 'text' }] }),
    ).rejects.toThrow('Word it differently')
  })

  test('the panel frames our own page and nothing else', async () => {
    const { client } = await assistant(token)
    const { contents } = await client.readResource({ uri: 'ui://church-cards/panel' })
    expect(contents[0]).toMatchObject({
      mimeType: 'text/html;profile=mcp-app',
      _meta: { ui: { csp: { frameDomains: [origin] } } },
    })
    for (const file of ['panel.js', 'app-with-deps.js']) {
      expect((await app.request(`${origin}/panel/${file}`)).status).toBe(200)
    }
  })

  test('bad input explains itself without giving anything away', async () => {
    const { call } = await assistant(token)
    await expect(call('travel_times', { tickets: ['Mabel'] })).rejects.toThrow('Unknown or expired ticket')
    await expect(call('suggest', { action: 'visit', tickets: [ids[0]], reason: 'x' })).rejects.toThrow(
      'Unknown or expired ticket',
    )
    await expect(
      call('book_visits', { visits: [{ ticket: "P' or 1=1 --", startsAt: '2030-01-01T00:00:00Z' }] }),
    ).rejects.toThrow('Unknown or expired ticket')
  })

  test('disconnecting ends their access', async () => {
    await it.as.pastor('disconnectAssistants')
    const { refresh_token: first } = await connect(it.pastor.cookie)
    const second = (await refresh(first)) ?? ''
    expect(second).not.toBe('')
    await it.as.pastor('disconnectAssistants')
    expect(await refresh(second)).toBeUndefined()
  })

  test('other roles cannot connect, and turning it off stops it', async () => {
    const { cookie, token: session } = await signIn('worker@example.com')
    await it.as.pastor('setStaff', { email: 'worker@example.com', name: 'Worker', roles: ['visitation', 'outreach'] })
    expect(await caller(session, it.church)('churches')).toHaveLength(1)
    await expect(assistant((await connect(cookie)).access_token)).rejects.toThrow('turn on assistants')
    await it.as.pastor('allowAssistants', { allow: false })
    await expect(assistant(token)).rejects.toThrow('turn on assistants')
  })

  test('nothing any assistant received names, locates or describes a member', () => {
    const everything = received.join('\n')
    expect(everything).toContain('most weeks')
    expect(secrets.filter((secret) => everything.includes(secret))).toEqual([])
    expect(ids.filter((id) => everything.includes(id))).toEqual([])
  })
})

test('the assistant login can read no tables directly', async () => {
  for (const table of ['person', 'house', 'note', 'app_user', 'auth.session', 'suggestion']) {
    await expect(aiDb`select * from ${aiDb.unsafe(table)}`).rejects.toThrow('permission denied')
  }
  await expect(aiDb`select * from roster(${randomUUID()})`).rejects.toThrow('permission denied')
})
