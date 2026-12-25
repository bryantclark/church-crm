import postgres from 'postgres'
import { env } from './env.ts'

const options = { transform: postgres.camel }
export const appDb = postgres(env.DATABASE_APP, options)
export const aiDb = postgres(env.DATABASE_AI, options)

export type Sql = postgres.TransactionSql
export type Who = { user: string; church?: string | undefined; viewAs?: string | undefined }

/** Runs `work` in one transaction as this user at this church. Postgres applies the permissions. */
export const as = <T>(who: Who, work: (sql: Sql) => Promise<T>, db = appDb) =>
  db.begin(async (sql) => {
    await sql`select set_config('app.user_id', ${who.user}, true), set_config('app.church_id', ${who.church ?? ''}, true),
      set_config('app.view_as', ${who.viewAs ?? ''}, true)`
    return work(sql)
  }) as Promise<T>
