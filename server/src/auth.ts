import { cimd } from '@better-auth/cimd'
import { fetchClientMetadataResource } from '@better-auth/cimd/node'
import { mcp } from '@better-auth/mcp'
import { betterAuth } from 'better-auth'
import { APIError, createAuthMiddleware } from 'better-auth/api'
import { bearer, emailOTP, jwt } from 'better-auth/plugins'
import { Pool } from 'pg'
import { env } from './env.ts'
import { sendMail } from './mail.ts'

export const mcpResource = `${env.URL}/mcp`

const database = new Pool({ connectionString: env.DATABASE_AUTH })

/** Codes asked for this hour, by email. Without this, many computers together could flood someone or guess a code. */
let asked = new Map<string, number>()
let hour = 0
const mostAnHour = 10

function countCode(email: string) {
  const now = Math.floor(Date.now() / 3_600_000)
  if (now !== hour) asked = new Map()
  hour = now
  const count = (asked.get(email) ?? 0) + 1
  asked.set(email, count)
  if (count > mostAnHour) {
    throw new APIError('TOO_MANY_REQUESTS', { message: 'Too many codes for this email. Try again in an hour.' })
  }
}

/** Ends what every assistant of this user was allowed to do. Each one stops within the hour. */
export async function disconnect(user: string) {
  await database.query('delete from "oauthRefreshToken" where "userId" = $1', [user])
  await database.query('delete from "oauthConsent" where "userId" = $1', [user])
}

export const auth = betterAuth({
  baseURL: env.URL,
  secret: env.SECRET,
  database,
  advanced: { database: { generateId: 'uuid' } },
  user: { modelName: 'app_user' },
  // Only signing in uses a code. These would be more ways to guess one.
  disabledPaths: [
    '/token',
    '/email-otp/check-verification-otp',
    '/email-otp/verify-email',
    '/email-otp/request-password-reset',
    '/email-otp/reset-password',
    '/email-otp/request-email-change',
    '/email-otp/change-email',
    '/forget-password/email-otp',
  ],
  hooks: {
    before: createAuthMiddleware(({ path, body }: { path: string; body?: { email?: unknown } }) => {
      if (path === '/email-otp/send-verification-otp') countCode(String(body?.email).toLowerCase())
      return Promise.resolve()
    }),
  },
  plugins: [
    emailOTP({
      otpLength: 8,
      storeOTP: 'hashed',
      sendVerificationOTP: ({ email, otp }) =>
        sendMail(email, `${otp} is your sign-in code`, `Your sign-in code is ${otp}. It works for 5 minutes.`),
    }),
    bearer(),
    jwt({ disableSettingJwtHeader: true }),
    mcp({
      loginPage: '/sign-in',
      consentPage: '/connect',
      resource: mcpResource,
      scopes: ['openid', 'offline_access'],
      // Assistants identify themselves with cimd() below. Without these, any user could register one by hand.
      clientPrivileges: () => false,
      resourcePrivileges: () => false,
    }),
    cimd({ fetchClientMetadataResource, metadataProfile: 'mcp-2026-07-28' }),
  ],
})
