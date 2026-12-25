import { randomUUID } from 'node:crypto'
import { vi } from 'vitest'
import type { Role } from '../src/actions/church.ts'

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
  const response = await post('/api/auth/sign-in/email-otp', { email, otp: codes.get(email) })
  return {
    token: response.headers.get('set-auth-token')!,
    cookie: response.headers
      .getSetCookie()
      .map((c) => c.split(';')[0])
      .join('; '),
  }
}

/** Calls an action. Throws `403: message` and so on when it is refused. */
export const caller =
  (token: string, church?: string, viewAs?: string) =>
  async (action: string, input?: unknown): Promise<any> => {
    const response = await post(`/api/${action}`, input, {
      authorization: `Bearer ${token}`,
      ...(church && { 'x-church': church }),
      ...(viewAs && { 'x-view-as': viewAs }),
    })
    const body = await response.json()
    if (!response.ok) throw new Error(`${response.status}: ${body.error}`)
    return body
  }

export type Call = ReturnType<typeof caller>

/** A church with one signed-in person for each role. */
export async function makeChurch() {
  const key = randomUUID().slice(0, 8)
  const email = (role: Role) => `${role}-${key}@example.com`
  const pastor = await signIn(email('pastor'))
  const { id: church } = await caller(pastor.token)('createChurch', { name: `Church ${key}`, pastor: 'Pastor person' })
  const as = { pastor: caller(pastor.token, church) } as Record<Role, Call>
  const ids = {} as Record<Role, string>
  for (const role of ['admin', 'visitation', 'attendance', 'outreach'] as const) {
    ids[role] = (await as.pastor('setStaff', { email: email(role), name: `${role} person`, roles: [role] })).id
    as[role] = caller((await signIn(email(role))).token, church)
  }
  ids.pastor = (await as.pastor('listStaff'))[0].id
  return { church, as, ids, pastor }
}
