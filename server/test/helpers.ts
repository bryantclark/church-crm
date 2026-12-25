import { randomUUID } from 'node:crypto'
import { vi } from 'vitest'
import type { Role } from '../src/actions/church.ts'
import type { Call } from '../src/api.ts'

const codes = new Map<string, string>()
vi.mock('../src/mail.ts', () => ({
  sendMail: async (to: string, subject: string) => {
    codes.set(to, subject.slice(0, 6))
  },
}))
/** Stands in for the file Claude publishes to identify itself. */
export const claude = {
  client_id: 'https://claude.ai/oauth/test-client.json',
  client_name: 'Claude',
  client_uri: 'https://claude.ai',
  redirect_uris: ['https://claude.ai/api/mcp/auth_callback'],
  grant_types: ['authorization_code', 'refresh_token'],
  response_types: ['code'],
  token_endpoint_auth_method: 'none',
}
vi.mock('@better-auth/cimd/node', () => ({ fetchClientMetadataResource: async () => Response.json(claude) }))
const { app } = await import('../src/index.ts')
const { aiDb } = await import('../src/db.ts')
export { aiDb, app }

export const post = (path: string, body?: unknown, headers: Record<string, string> = {}) =>
  app.request(`http://localhost:3000${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'http://localhost:3000', ...headers },
    body: JSON.stringify(body),
  })

export async function signIn(email: string) {
  await post('/api/auth/email-otp/send-verification-otp', { email, type: 'sign-in' })
  const { headers } = await post('/api/auth/sign-in/email-otp', { email, otp: codes.get(email) })
  const cookies = headers.getSetCookie().map((cookie) => cookie.split(';')[0])
  return { token: headers.get('set-auth-token') ?? '', cookie: cookies.join('; ') }
}

/** Calls an action. Throws `403: message` and so on when it is refused. */
export const caller =
  (token: string, church?: string, viewAs?: Role): Call =>
  async (action, input) => {
    const response = await post(`/api/${action}`, input, {
      authorization: `Bearer ${token}`,
      ...(church && { 'x-church': church }),
      ...(viewAs && { 'x-view-as': viewAs }),
    })
    if (!response.ok) throw new Error(`${response.status}: ${await response.text()}`)
    return response.json() as never
  }

/** The item that matches. Fails the test when there is none. */
export function find<T>(items: readonly T[], matches: (item: T) => boolean = () => true): T {
  const found = items.find(matches)
  if (found === undefined) throw new Error('Nothing matched')
  return found
}

export const days = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString()
export const at = (address: string) => ({ address, city: 'Dayton', state: 'OH', zip: '45402' })
export const fieldNamed = async (call: Call, name: string) =>
  find(await call('listFields'), (field) => field.name === name).id
export const homeOf = async (call: Call, id: string) => find((await call('getPerson', { id })).houses).id

/** A church with one signed-in person for each role. */
export async function makeChurch() {
  const key = randomUUID().slice(0, 8)
  const join = async (name: Role) => {
    const { id } = await call('setStaff', {
      email: `${name}-${key}@example.com`,
      name: `${name} person`,
      roles: [name],
    })
    const { token } = await signIn(`${name}-${key}@example.com`)
    return { id, call: caller(token, church) }
  }
  const pastor = await signIn(`pastor-${key}@example.com`)
  const { id: church } = await caller(pastor.token)('createChurch', { name: `Church ${key}`, pastor: 'Pastor person' })
  const call = caller(pastor.token, church)
  const { id } = find(await call('listStaff'))
  const staff = {
    pastor: { id, call },
    admin: await join('admin'),
    visitation: await join('visitation'),
    attendance: await join('attendance'),
    outreach: await join('outreach'),
  }
  const { admin, visitation, attendance, outreach } = staff
  return {
    church,
    pastor,
    as: {
      pastor: call,
      admin: admin.call,
      visitation: visitation.call,
      attendance: attendance.call,
      outreach: outreach.call,
    },
    ids: { pastor: id, admin: admin.id, visitation: visitation.id, attendance: attendance.id, outreach: outreach.id },
  }
}
