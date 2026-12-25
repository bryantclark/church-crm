import { cimd } from '@better-auth/cimd'
import { fetchClientMetadataResource } from '@better-auth/cimd/node'
import { mcp } from '@better-auth/mcp'
import { betterAuth } from 'better-auth'
import { bearer, emailOTP, jwt } from 'better-auth/plugins'
import { Pool } from 'pg'
import { env } from './env.ts'
import { sendMail } from './mail.ts'

export const mcpResource = `${env.URL}/mcp`

export const auth = betterAuth({
  baseURL: env.URL,
  secret: env.SECRET,
  database: new Pool({ connectionString: env.DATABASE_AUTH }),
  advanced: { database: { generateId: 'uuid' } },
  user: { modelName: 'app_user' },
  disabledPaths: ['/token'],
  plugins: [
    emailOTP({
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
