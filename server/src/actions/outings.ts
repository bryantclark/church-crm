import { z } from 'zod'
import { action, one, moment, Refused } from '../action.ts'
import { point, type Point } from '../route.ts'
import { answers, answersInput, saveAnswers, type AnswerValue } from './answers.ts'
import type { Field } from './fields.ts'
import { addressInput, visitResult, type VisitResult } from './houses.ts'

export type Outing = {
  id: string
  name: string
  startsAt: Date
  endsAt: Date
  formId: string | null
  volunteers: { id: string; name: string }[]
  houses: number
  visited: number
}

export const listOutings = action(
  z.void(),
  (sql) => sql<Outing[]>`
  select o.id, o.name, o.starts_at, o.ends_at, o.form_id,
    coalesce((select json_agg(json_build_object('id', v.user_id, 'name', u.name) order by u.name)
      from outing_volunteer v left join staff u using (user_id) where v.outing_id = o.id), '[]') as volunteers,
    (select count(*)::int from outing_house h where h.outing_id = o.id) as houses,
    (select count(distinct house_id)::int from visit v where v.outing_id = o.id) as visited
  from outing o order by o.starts_at desc`,
)

export const listForms = action(
  z.void(),
  (sql) => sql<{ id: string; name: string; fieldIds: string[] }[]>`
  select f.id, f.name, array(select field_id from form_field x where x.form_id = f.id order by position) as field_ids
  from form f order by f.name`,
)

export const saveForm = action(
  z.object({ id: z.uuid().optional(), name: z.string().trim().min(1), fieldIds: z.array(z.uuid()) }),
  async (sql, { id, name, fieldIds }) => {
    const form = one(
      id
        ? await sql<{ id: string }[]>`update form set name = ${name} where id = ${id} returning id`
        : await sql<{ id: string }[]>`insert into form (name) values (${name}) returning id`,
    )
    await sql`delete from form_field where form_id = ${form.id}`
    const questions = fieldIds.map((fieldId, position) => ({ formId: form.id, fieldId, position }))
    if (questions.length) await sql`insert into form_field ${sql(questions)}`
    const [hidden] = await sql<{ name: string }[]>`
      select name from field where id = any (${fieldIds}::uuid[]) and 'outreach' <> all (visible_to)`
    if (hidden) throw new Refused(`Outreach can't see "${hidden.name}". Change who sees that field first.`)
    return form
  },
)

export type OutingHouse = Point & {
  id: string
  address: string
  unit: string
  doNotVisit: boolean
  skip: boolean
  visited: boolean
}

/** Everything a phone needs to run the outing without a signal. */
export const getOuting = action(z.object({ id: z.uuid() }), async (sql, { id }, who) => {
  const outing = one(
    await sql<Pick<Outing, 'id' | 'name' | 'startsAt' | 'endsAt' | 'formId'>[]>`
    select id, name, starts_at, ends_at, form_id from outing where id = ${id}`,
  )
  return {
    ...outing,
    houses: await sql<OutingHouse[]>`
      select house_id as id, address, unit, lon, lat, do_not_visit, skip, visited from outing_map(${id})`,
    questions: await sql<Pick<Field, 'id' | 'name' | 'type' | 'options'>[]>`
      select f.id, f.name, f.type::text, f.options from form_field x join field f on f.id = x.field_id
      where x.form_id = ${outing.formId} and not f.archived and 'outreach' = any (f.visible_to) order by x.position`,
    defaults: await answers(sql, 'outing', id),
    visits: await sql<UploadedVisit[]>`
      select v.id, v.house_id, v.visited_at, v.result, v.user_id = ${who.user} as mine,
        coalesce((select json_object_agg(field_id, value) from field_value where visit_id = v.id), '{}') as answers
      from visit v where v.outing_id = ${id} order by v.visited_at desc`,
  }
})

export type UploadedVisit = {
  id: string
  houseId: string
  visitedAt: Date
  result: VisitResult | null
  /** Only the volunteer who made a visit can change it. */
  mine: boolean
  answers: Record<string, AnswerValue>
}

export const saveOuting = action(
  z.object({
    id: z.uuid().optional(),
    name: z.string().trim().min(1),
    startsAt: moment,
    endsAt: moment,
    formId: z.uuid().nullable(),
    volunteerIds: z.array(z.uuid()),
    houseIds: z.array(z.uuid()).max(2000),
    defaults: answersInput.default({}),
  }),
  async (sql, { id, volunteerIds, houseIds, defaults, ...rest }) => {
    const outing = one(
      id
        ? await sql<{ id: string }[]>`update outing set ${sql(rest)} where id = ${id} returning id`
        : await sql<{ id: string }[]>`insert into outing ${sql(rest)} returning id`,
    )
    await sql`delete from outing_volunteer where outing_id = ${outing.id} and user_id <> all (${volunteerIds}::uuid[])`
    await sql`insert into outing_volunteer (outing_id, user_id)
      select ${outing.id}, u from unnest(${volunteerIds}::uuid[]) u on conflict do nothing`
    await sql`delete from outing_house h where outing_id = ${outing.id} and house_id <> all (${houseIds}::uuid[])
      and not exists (select from visit v where v.outing_id = h.outing_id and v.house_id = h.house_id)`
    await sql`insert into outing_house (outing_id, house_id)
      select ${outing.id}, h from unnest(${houseIds}::uuid[]) h on conflict do nothing`
    await saveAnswers(sql, 'outing', outing.id, defaults)
    return outing
  },
)

export const deleteOuting = action(z.object({ id: z.uuid() }), async (sql, { id }) => {
  await sql`delete from visit where outing_id = ${id}`
  one(await sql`delete from outing where id = ${id} returning id`)
})

/** Adds every public address inside an outline drawn on the map to this church's houses, and returns them all. */
export const housesInside = action(
  z.object({
    outline: z.array(point).min(3).max(200),
  }),
  async (sql, { outline }) => {
    const corners = outline.map(({ lon, lat }) => `${lon} ${lat}`)
    const ring = [...corners, corners[0]].join(', ')
    const area = sql`st_geomfromtext(${`POLYGON((${ring}))`}, 4326)::geography`
    await sql`insert into house (address, unit, city, state, zip, location)
      select address, unit, city, state, zip, location from address_point
      where st_covers(${area}, location) limit 2000 on conflict do nothing`
    return sql<(Point & { id: string; address: string; unit: string; doNotVisit: boolean })[]>`
      select id, address, unit, st_x(location::geometry) as lon, st_y(location::geometry) as lat,
             do_not_visit_at is not null as do_not_visit
      from house where st_covers(${area}, location) order by address, unit limit 2000`
  },
)

export const uploadVisits = action(
  z.object({
    outingId: z.uuid(),
    visits: z
      .array(
        z.object({
          id: z.uuid(),
          houseId: z.uuid(),
          visitedAt: moment,
          result: visitResult.nullable(),
          answers: answersInput,
        }),
      )
      .max(500),
  }),
  async (sql, { outingId, visits }) => {
    // Everyone goes in the same order, so two uploads never wait for each other.
    for (const visit of visits.toSorted((a, b) => a.houseId.localeCompare(b.houseId))) {
      await sql`select upload_visit(${visit.id}, ${outingId}, ${visit.houseId}, ${visit.visitedAt}, ${visit.result}, ${sql.json(visit.answers)})`
    }
  },
)

export const removeVisit = action(z.object({ id: z.uuid() }), async (sql, { id }) => {
  await sql`select remove_visit(${id})`
})

export const addMissingHouse = action(
  addressInput.omit({ unit: true }).extend({ outingId: z.uuid(), ...point.shape }),
  async (sql, { outingId, address, city, state, zip, lon, lat }) =>
    one(
      await sql<{ id: string | null }[]>`
    select add_missing_house(${outingId}, ${address}, '', ${city}, ${state}, ${zip}, ${lon}, ${lat}) as id`,
    ),
)
