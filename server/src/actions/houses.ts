import { z } from 'zod'
import { action, one } from '../action.ts'
import type { Sql } from '../db.ts'
import { point, type Point } from '../route.ts'
import { answers, answersInput, saveAnswers, type Answer } from './answers.ts'
import type { Status } from './people.ts'

export const addressInput = z.object({
  address: z.string().trim().min(1),
  unit: z.string().trim().default(''),
  city: z.string().trim().min(1),
  state: z.string().trim().length(2).toUpperCase(),
  zip: z
    .string()
    .trim()
    .regex(/^\d{5}$/),
})

export const addressLine = (sql: Sql) => sql`concat_ws(' ', h.address, nullif(h.unit, ''))`

/** Finds or creates the house, taking its map point from the public address list. */
export async function saveHouse(sql: Sql, house: z.infer<typeof addressInput>) {
  const { address, unit, city, state, zip } = house
  return one(
    await sql<{ id: string }[]>`
    insert into house (address, unit, city, state, zip, location)
    values (${address}, ${unit}, ${city}, ${state}, ${zip}, (
      select location from address_point p where lower(p.address) = lower(${address}) and p.zip = ${zip}
      order by p.unit <> ${unit} limit 1))
    on conflict (church_id, address, unit, city, state, zip) do update set address = excluded.address
    returning id`,
  ).id
}

export const searchAddresses = action(
  z.object({ text: z.string().trim().min(3) }),
  (sql, { text }) => sql<(z.infer<typeof addressInput> & Point)[]>`
  select address, unit, city, state, zip, st_x(location::geometry) as lon, st_y(location::geometry) as lat from address_point
  where lower(address) like lower(${text.replaceAll(/[\\%_]/g, '\\$&')}) || '%' order by address, unit limit 8`,
)

export type House = {
  id: string
  address: string
  unit: string
  city: string
  state: string
  zip: string
  lon: number | null
  lat: number | null
  doNotVisitAt: Date | null
  people: { id: string; name: string | null; status: Status }[]
  visits: { id: string; visitedAt: string; result: VisitResult | null; outing: string | null }[]
  answers: Answer[]
}
export const visitResult = z.enum(['no_answer', 'talked', 'declined', 'do_not_return'])
export type VisitResult = z.infer<typeof visitResult>

export const getHouse = action(z.object({ id: z.uuid() }), async (sql, { id }) => {
  const house = one(
    await sql<Omit<House, 'answers'>[]>`
    select h.id, h.address, h.unit, h.city, h.state, h.zip, h.do_not_visit_at,
      st_x(h.location::geometry) as lon, st_y(h.location::geometry) as lat,
      coalesce((select json_agg(json_build_object('id', p.id, 'name', p.name, 'status', p.status))
        from residence r join person p on p.id = r.person_id where r.house_id = h.id), '[]') as people,
      coalesce((select json_agg(json_build_object('id', v.id, 'visitedAt', v.visited_at, 'result', v.result, 'outing', o.name)
          order by v.visited_at desc)
        from visit v left join outing o on o.id = v.outing_id where v.house_id = h.id), '[]') as visits
    from house h where h.id = ${id}`,
  )
  await sql`insert into access_log (action) values ('open_house')`
  return { ...house, answers: await answers(sql, 'house', id) }
})

export const updateHouse = action(
  z.object({
    id: z.uuid(),
    doNotVisit: z.boolean().optional(),
    location: point.optional(),
    answers: answersInput.optional(),
  }),
  async (sql, { id, doNotVisit, location, answers: changed }) => {
    if (doNotVisit !== undefined) {
      one(await sql`update house set do_not_visit_at = ${doNotVisit ? new Date() : null} where id = ${id} returning id`)
    }
    if (location) {
      one(
        await sql`update house set location = st_point(${location.lon}, ${location.lat}, 4326) where id = ${id} returning id`,
      )
    }
    if (changed) await saveAnswers(sql, 'house', id, changed)
  },
)
