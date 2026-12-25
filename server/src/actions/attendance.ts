import { z } from 'zod'
import { action, one } from '../action.ts'

export type Gathering = { id: string; name: string; startsAt: Date; count: number }

export const listGatherings = action(
  z.void(),
  (sql) => sql<Gathering[]>`
  select g.id, g.name, g.starts_at, count(a.person_id)::int as count
  from gathering g left join attendance a on a.gathering_id = g.id
  group by g.id order by g.starts_at desc limit 60`,
)

export const saveGathering = action(
  z.object({ id: z.uuid().optional(), name: z.string().trim().min(1), startsAt: z.coerce.date() }),
  async (sql, { id, ...gathering }) =>
    one(
      id
        ? await sql<{ id: string }[]>`update gathering set ${sql(gathering)} where id = ${id} returning id`
        : await sql<{ id: string }[]>`insert into gathering ${sql(gathering)} returning id`,
    ),
)

export const deleteGathering = action(z.object({ id: z.uuid() }), async (sql, { id }) => {
  one(await sql`delete from gathering where id = ${id} returning id`)
})

export type RosterRow = { id: string; name: string | null; present: boolean; usual: boolean }

/** Everyone who can be marked, regulars first. */
export const getRoster = action(
  z.object({ gatheringId: z.uuid() }),
  (sql, { gatheringId }) => sql<RosterRow[]>`
  select person_id as id, name, present, recent_count > 0 as usual from roster(${gatheringId})`,
)

export const markAttendance = action(
  z.object({ gatheringId: z.uuid(), personId: z.uuid(), present: z.boolean() }),
  async (sql, { present, ...row }) => {
    if (present) await sql`insert into attendance ${sql(row)} on conflict do nothing`
    else await sql`delete from attendance where gathering_id = ${row.gatheringId} and person_id = ${row.personId}`
  },
)

/** The id comes from the caller because someone who only takes attendance cannot read the new card back. */
export const addVisitor = action(
  z.object({ gatheringId: z.uuid(), personId: z.uuid(), name: z.string().trim().min(1) }),
  async (sql, { gatheringId, personId, name }) => {
    await sql`insert into person (id, name) values (${personId}, ${name})`
    await sql`insert into attendance ${sql({ gatheringId, personId })}`
  },
)
