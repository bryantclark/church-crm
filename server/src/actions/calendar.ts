import { z } from 'zod'
import { action, one } from '../action.ts'
import { googleRefreshToken, googleUrl, syncCalendar } from '../calendar.ts'
import { env } from '../env.ts'

export const getCalendar = action(
  z.object({ inApp: z.boolean().default(false) }).default({ inApp: false }),
  async (sql, { inApp }, who) => {
    await sql`insert into calendar default values on conflict do nothing`
    const link = one(
      await sql<{ token: string; google: boolean }[]>`
    select token, google_refresh_token is not null as google from calendar`,
    )
    return {
      feedUrl: `${env.URL}/calendar/${link.token}.ics`,
      google: link.google,
      googleUrl: googleUrl(who, inApp),
    }
  },
)

export const connectGoogle = action(
  z.object({ code: z.string(), state: z.string() }),
  async (sql, { code, state }, who) => {
    const token = await googleRefreshToken(code, state, who)
    await sql`insert into calendar ${sql({ googleRefreshToken: token })}
      on conflict (church_id, user_id) do update set google_refresh_token = excluded.google_refresh_token`
  },
  syncCalendar,
)

/** Replaces the private feed address and forgets Google. */
export const resetCalendar = action(z.void(), async (sql) => {
  await sql`delete from calendar`
})
