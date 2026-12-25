import { z } from 'zod'
import { action, one, moment } from '../action.ts'
import { syncCalendars } from '../calendar.ts'
import { point, roadMiles, shortest, type Point } from '../route.ts'
import { addressLine } from './houses.ts'
import type { Status } from './people.ts'

export type Pin = Point & { personId: string; name: string | null; status: Status; houseId: string; address: string }

export const listPins = action(
  z.void(),
  (sql) => sql<Pin[]>`
  select person_id, name, status, house_id, ${addressLine(sql)} as address,
         st_x(location::geometry) as lon, st_y(location::geometry) as lat from mapped_person h`,
)

export type Visit = {
  id: string
  personId: string
  userId: string
  visitor: string
  /** Whether the person asking is the one visiting. */
  mine: boolean
  name: string | null
  startsAt: Date | null
}

export const listVisits = action(
  z.void(),
  (sql, _, { user }) => sql<Visit[]>`
  select a.id, a.user_id = ${user} as mine, a.person_id, a.user_id, u.name as visitor, p.name, a.starts_at
  from assignment a join person p on p.id = a.person_id left join staff u using (user_id)
  where a.completed_at is null order by a.starts_at nulls last, p.name`,
)

type Owner = { userId: string }

export const assignVisit = action(
  z.object({ personId: z.uuid(), userId: z.uuid(), startsAt: moment.optional() }),
  async (sql, { startsAt = null, ...visit }) => {
    await sql`insert into assignment ${sql({ ...visit, startsAt })}
      on conflict (person_id, user_id) where completed_at is null do update set starts_at = coalesce(excluded.starts_at, assignment.starts_at)`
    return [{ userId: visit.userId }]
  },
  syncCalendars,
)

export const completeVisit = action(
  z.object({ id: z.uuid() }),
  async (sql, { id }, { user }) => {
    const done = await sql<Owner[]>`update assignment set completed_at = now() where id = ${id} returning user_id`
    if (done.length) return done
    await sql`select complete_assignment(${id})`
    return [{ userId: user }]
  },
  syncCalendars,
)

export const cancelVisit = action(
  z.object({ id: z.uuid() }),
  async (sql, { id }) => [one(await sql<Owner[]>`delete from assignment where id = ${id} returning user_id`)],
  syncCalendars,
)

type Stop = Point & { id: string; name: string | null; address: string }

/** The shortest order to visit these people. Anyone without a usable address comes back in `missing`. */
export const planRoute = action(
  z.object({ personIds: z.array(z.uuid()).max(60), start: point.optional() }),
  async (sql, { personIds: ids, start }) => {
    const personIds = [...new Set(ids)]
    const stops = await sql<Stop[]>`
      select distinct on (person_id) person_id as id, name, ${addressLine(sql)} as address,
             st_x(location::geometry) as lon, st_y(location::geometry) as lat
      from mapped_person h where person_id = any (${personIds}::uuid[])`
    const listed = personIds.flatMap((id) => stops.find((stop) => stop.id === id) ?? [])
    const from = start ? [start] : []
    const ordered = shortest<Point | Stop>([...from, ...listed])
    return {
      stops: ordered.filter((stop) => 'id' in stop),
      miles: roadMiles(ordered),
      milesSaved: roadMiles([...from, ...listed]) - roadMiles(ordered),
      missing: await sql<{ id: string; name: string | null }[]>`
        select id, name from person where id = any (${personIds}::uuid[]) and id <> all (${stops.map((s) => s.id)}::uuid[])`,
    }
  },
)

export type Place = Point & { label: string; personId: string | null; averageMiles: number; farthestMiles: number }

/** Homes, the church, and the midpoint, closest to everyone first. */
export const findMeetingPlace = action(
  z.object({ personIds: z.array(z.uuid()).min(2).max(60) }),
  (sql, { personIds }) => sql<Place[]>`
  with home as (
    select distinct on (person_id) person_id, name, location from mapped_person where person_id = any (${personIds}::uuid[])
  ), place as (
    select name as label, person_id, location from home
    union all select 'Church', null, location from church where location is not null
    union all select 'The midpoint', null, st_geometricmedian(st_collect(location::geometry))::geography from home having count(*) > 0
  )
  select label, place.person_id, st_x(place.location::geometry) as lon, st_y(place.location::geometry) as lat,
         avg(st_distance(place.location, home.location)) * 1.3 / 1609 as average_miles,
         max(st_distance(place.location, home.location)) * 1.3 / 1609 as farthest_miles
  from place cross join home group by 1, 2, 3, 4 order by average_miles limit 6`,
)
