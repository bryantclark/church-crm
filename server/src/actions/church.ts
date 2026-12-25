import { z } from 'zod'
import { action, one } from '../action.ts'
import { disconnect } from '../auth.ts'
import { syncCalendar } from '../calendar.ts'
import { as } from '../db.ts'
import { env } from '../env.ts'

export const role = z.enum(['pastor', 'admin', 'visitation', 'attendance', 'outreach'])
export type Role = z.infer<typeof role>

export const churches = action(
  z.void(),
  (sql) => sql<{ id: string; name: string; roles: Role[]; assistants: boolean }[]>`
  select id, name, roles::text[], assistants from my_churches()`,
)

const isForOne = env.CHURCHES === 'one'

/** Whether this server takes another church. */
export const canCreateChurch = action(z.void(), async (sql) => {
  if (!isForOne) return true
  return !one(await sql<{ found: boolean }[]>`select any_church() as found`).found
})

export const createChurch = action(
  z.object({ name: z.string().trim().min(1), pastor: z.string().trim().min(1) }),
  async (sql, { name, pastor }) =>
    one(await sql<{ id: string }[]>`select create_church(${name}, ${pastor}, ${isForOne}) as id`),
)

export const getChurch = action(z.void(), async (sql) =>
  one(
    await sql<
      {
        id: string
        name: string
        timezone: string
        absenceWeeks: number
        contactExpiryMonths: number
        address: string | null
        lon: number | null
        lat: number | null
        assistants: boolean
      }[]
    >`
  select id, name, timezone, absence_weeks, contact_expiry_months, address,
         st_x(location::geometry) as lon, st_y(location::geometry) as lat,
         exists (select from ai_access) as assistants
  from church`,
  ),
)

export const saveChurch = action(
  z
    .object({
      name: z.string().trim().min(1),
      timezone: z.string(),
      absenceWeeks: z.int().min(1).max(52),
      contactExpiryMonths: z.int().min(1).max(120),
      address: z.string().nullable(),
      lon: z.number().nullable(),
      lat: z.number().nullable(),
    })
    .partial(),
  async (sql, { lon, lat, ...rest }) => {
    if (Object.keys(rest).length) one(await sql`update church set ${sql(rest)} returning id`)
    if (lon !== undefined && lat !== undefined) {
      one(await sql`update church set location = st_point(${lon}, ${lat}, 4326) returning id`)
    }
  },
)

export const allowAssistants = action(z.object({ allow: z.boolean() }), async (sql, { allow }) => {
  if (allow) await sql`insert into ai_access default values on conflict do nothing`
  else await sql`delete from ai_access`
})

/** Signs the user's own assistants out. */
export const disconnectAssistants = action(z.void(), (_, __, { user }) => disconnect(user))

export const listStaff = action(
  z.void(),
  (sql) => sql<{ id: string; name: string; email: string; roles: Role[] }[]>`
  select u.id, s.name, u.email, array_agg(m.role order by m.role)::text[] as roles
  from membership m join app_user u on u.id = m.user_id join staff s using (user_id)
  group by u.id, s.name order by min(m.role), s.name`,
)

export const setStaff = action(
  z.object({ email: z.email().toLowerCase(), name: z.string().trim().min(1), roles: z.array(role) }),
  async (sql, { email, name, roles }) => {
    const { id } = one(await sql<{ id: string }[]>`select set_staff(${email}, ${name}, ${roles}::staff_role[]) as id`)
    return { id, hasLeft: !roles.length }
  },
  async ({ church }, { id, hasLeft }) => {
    const member = { user: id, church }
    await syncCalendar(member)
    if (hasLeft) await as(member, (sql) => sql`delete from calendar`)
  },
)

export const listLog = action(
  z.void(),
  (sql) => sql<
    {
      id: string
      user: string | null
      action: string
      person: string | null
      at: Date
    }[]
  >`
  select l.id, u.name as "user", l.action, p.name as person, l.at
  from access_log l left join staff u using (user_id) left join person p on p.id = l.person_id
  order by l.id desc limit 200`,
)
