import { beforeAll, expect, test } from 'vitest'
import { app, makeChurch, post, signIn } from './helpers.ts'

let it: Awaited<ReturnType<typeof makeChurch>>
let headers: Record<string, string>
beforeAll(async () => {
  it = await makeChurch()
  headers = { authorization: `Bearer ${it.pastor.token}`, 'x-church': it.church }
})

test.each(['nothing', 'constructor', '__proto__', 'role', 'saveHouse'])('%s is not an action', async (name) => {
  expect((await post(`/api/${name}`, {}, headers)).status).toBe(404)
})

test.each([
  ['no token', {}],
  ['a made-up token', { authorization: 'Bearer nope' }],
])('%s gets nothing', async (_, sent: Record<string, string>) => {
  expect((await post('/api/listPeople', undefined, sent)).status).toBe(401)
})

test('a cookie alone is not enough, so another website cannot act as the user', async () => {
  const { cookie } = await signIn('cookie@example.com')
  expect(cookie).toContain('session')
  expect((await post('/api/churches', undefined, { cookie })).status).toBe(401)
})

test('a broken request is explained', async () => {
  const response = await app.request('/api/savePerson', { method: 'POST', headers, body: '{' })
  expect(response.status).toBe(400)
  expect(await response.json()).toEqual({ error: 'That request was not valid.' })
})

test('a time needs its time zone', async () => {
  for (const startsAt of ['2030-05-04T10:00', null, 0]) {
    expect((await post('/api/saveGathering', { name: 'Sunday', startsAt }, headers)).status).toBe(400)
  }
})

test('two of the same are refused without repeating what the database said', async () => {
  const field = { appliesTo: 'person', name: 'Allergies', type: 'text', visibleTo: ['pastor'] }
  expect((await post('/api/saveField', field, headers)).status).toBe(200)
  const again = await post('/api/saveField', field, headers)
  expect(again.status).toBe(409)
  expect(await again.json()).toEqual({ error: 'That already exists.' })
})

test.each([
  ['/api/auth/email-otp/send-verification-otp', 200_000],
  ['/mcp', 200_000],
  ['/api/importPeople', 11_000_000],
])('%s refuses a huge request', async (path, size) => {
  const response = await post(path, 'x'.repeat(size), headers)
  expect(response.status).toBe(413)
  expect(await response.json()).toEqual({ error: 'That is too large to send.' })
})

const ask = async (email: string) =>
  (await post('/api/auth/email-otp/send-verification-otp', { email, type: 'sign-in' })).status

test('nobody can be flooded with sign-in codes', async () => {
  for (let n = 0; n < 10; n++) expect(await ask('busy@example.com')).toBe(200)
  expect(await ask('busy@example.com')).toBe(429)
  expect(await ask('Busy@Example.com')).toBe(429)
  expect(await ask('calm@example.com')).toBe(200)
})

test('only Claude may show the app inside another page', async () => {
  const response = await app.request('/panel/panel.js')
  expect(response.headers.get('content-security-policy')).toMatch(
    /^frame-ancestors https:\/\/\w+\.claudemcpcontent\.com https:\/\/claude\.ai;/,
  )
  expect(response.headers.get('x-content-type-options')).toBe('nosniff')
})
