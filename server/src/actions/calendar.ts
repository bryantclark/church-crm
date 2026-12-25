import { z } from 'zod'
import { action, one } from '../action.ts'
import { googleUrl } from '../calendar.ts'
import { env } from '../env.ts'

export const getCalendar = action(z.void(), async (sql, _, who) => {
  await sql`insert into calendar default values on conflict do nothing`
  const link = one(
    await sql<{ token: string; google: boolean }[]>`
    select token, google_refresh_token is not null as google from calendar`,
  )
  return {
    feedUrl: `${env.URL}/calendar/${link.token}.ics`,
    google: link.google,
    googleUrl: env.GOOGLE_CLIENT_ID ? googleUrl(who) : null,
  }
})

/** Replaces the private feed address and forgets Google. */
export const resetCalendar = action(z.void(), async (sql) => {
  await sql`delete from calendar`
})
