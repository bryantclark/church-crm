import { z } from 'zod'

const postgresUrl = z.string().startsWith('postgres')

export const env = z
  .object({
    /** Public address of this server, without a trailing slash. */
    URL: z.url().default('http://localhost:3000'),
    PORT: z.coerce.number().default(3000),
    SECRET: z
      .string()
      .min(32)
      .prefault(process.env.NODE_ENV === 'production' ? '' : 'development-only-secret-0123456789'),
    /** `one` lets nobody add another church after the first. */
    CHURCHES: z.enum(['one', 'many']).default('many'),
    /** One database, three logins, each with only the access it needs. */
    DATABASE_APP: postgresUrl.default('postgres://app:app@localhost/church_cards'),
    DATABASE_AI: postgresUrl.default('postgres://ai:ai@localhost/church_cards'),
    DATABASE_AUTH: postgresUrl.default('postgres://auth:auth@localhost/church_cards'),
    /** Without this, sign-in codes are printed to the console. */
    SMTP_URL: z.string().optional(),
    MAIL_FROM: z.string().default('Church Cards <no-reply@localhost>'),
    GOOGLE_CLIENT_ID: z.string().optional(),
    GOOGLE_CLIENT_SECRET: z.string().optional(),
  })
  .parse(process.env)
