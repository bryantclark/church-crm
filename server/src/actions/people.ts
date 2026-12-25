import { z } from 'zod'
import { action, one } from '../action.ts'
import { syncCalendars } from '../calendar.ts'
import type { Sql } from '../db.ts'
import { answers, answersInput, saveAnswers, type Answer } from './answers.ts'
import { addressInput, addressLine, saveHouse } from './houses.ts'

const status = z.enum(['contact', 'visitor', 'regular', 'member'])
export type Status = z.infer<typeof status>

export type PersonRow = {
  id: string
  name: string | null
  status: Status
  houseId: string | null
  address: string | null
  weeksAway: number | null
}

export const listPeople = action(
  z.void(),
  (sql) => sql<PersonRow[]>`
  select p.id, p.name, p.status, h.id as house_id, h.address,
         extract(day from now() - a.last_attended)::int / 7 as weeks_away
  from person p
  left join lateral (
    select h.id, ${addressLine(sql)} as address from residence r join house h on h.id = r.house_id
    where r.person_id = p.id order by h.address limit 1) h on true
  left join absentee a on a.person_id = p.id
  order by lower(regexp_replace(p.name, '^.* ', '')), p.name`,
)

export type Person = {
  id: string
  name: string | null
  status: Status
  consentAt: Date | null
  hideFromAi: boolean
  absenceSnoozedUntil: string | null
  lastAttended: Date | null
  /** One entry per week for the last 13, oldest first. */
  weeks: boolean[]
  houses: { id: string; address: string; city: string; hidden: boolean }[]
  notes: { id: string; body: string; author: string | null; createdAt: string }[]
  assignments: { id: string; userId: string; name: string; startsAt: string | null }[]
  answers: Answer[]
}

export const getPerson = action(z.object({ id: z.uuid() }), async (sql, { id }) => {
  const person = one(
    await sql<Omit<Person, 'answers'>[]>`
    select p.id, p.name, p.status, p.consent_at, p.hide_from_ai, p.absence_snoozed_until::text,
      (select max(g.starts_at) from attendance a join gathering g on g.id = a.gathering_id
       where a.person_id = p.id) as last_attended,
      array(select exists (
          select from attendance a join gathering g on g.id = a.gathering_id
          where a.person_id = p.id and g.starts_at > now() - make_interval(weeks => n)
            and g.starts_at <= now() - make_interval(weeks => n - 1))
        from generate_series(13, 1, -1) n) as weeks,
      coalesce((select json_agg(json_build_object('id', h.id, 'address', ${addressLine(sql)}, 'city', h.city, 'hidden', r.hidden))
        from residence r join house h on h.id = r.house_id where r.person_id = p.id), '[]') as houses,
      coalesce((select json_agg(json_build_object('id', n.id, 'body', n.body, 'author', u.name, 'createdAt', n.created_at)
          order by n.created_at desc)
        from note n left join staff u on u.user_id = n.author_id where n.person_id = p.id), '[]') as notes,
      coalesce((select json_agg(json_build_object('id', a.id, 'userId', a.user_id, 'name', u.name, 'startsAt', a.starts_at))
        from assignment a join staff u using (user_id)
        where a.person_id = p.id and a.completed_at is null), '[]') as assignments
    from person p where p.id = ${id}`,
  )
  await sql`insert into access_log (action, person_id) values ('open', ${id})`
  return { ...person, answers: await answers(sql, 'person', id) }
})

export const savePerson = action(
  z.object({
    id: z.uuid().optional(),
    name: z
      .string()
      .trim()
      .transform((name) => name || null)
      .nullable()
      .optional(),
    status: status.optional(),
    consent: z.boolean().optional(),
    hideFromAi: z.boolean().optional(),
    answers: answersInput.optional(),
    address: addressInput.nullable().optional(),
    addressHidden: z.boolean().optional(),
  }),
  async (sql, { id: existing, consent, answers: changed, address, addressHidden, ...rest }) => {
    const row = { ...rest, ...(consent !== undefined && { consentAt: consent ? new Date() : null }) }
    const id = existing ?? (await addPerson(sql, row))
    if (existing && Object.keys(row).length) one(await sql`update person set ${sql(row)} where id = ${id} returning id`)
    if (changed) await saveAnswers(sql, 'person', id, changed)
    if (address !== undefined) await moveTo(sql, id, address)
    if (addressHidden !== undefined) await sql`update residence set hidden = ${addressHidden} where person_id = ${id}`
    const isOnCalendars = existing && [rest.name, address, addressHidden].some((change) => change !== undefined)
    return { id, visits: isOnCalendars ? await openVisits(sql, id) : [] }
  },
  (who, { visits }) => syncCalendars(who, visits),
)

/** Who is due to visit someone, so their calendars can be kept right. */
const openVisits = (sql: Sql, person: string) =>
  sql<{ userId: string }[]>`select user_id from assignment where person_id = ${person} and completed_at is null`

const addPerson = async (sql: Sql, row: object) =>
  one(await sql<{ id: string }[]>`insert into person ${sql({ status: 'visitor', ...row })} returning id`).id

async function moveTo(sql: Sql, person: string, address: z.infer<typeof addressInput> | null) {
  // Two moves at once take turns, so a hidden address stays hidden.
  await sql`select from person where id = ${person} for no key update`
  const house = address && (await saveHouse(sql, address))
  const left = await sql<{ hidden: boolean }[]>`
    delete from residence where person_id = ${person} and house_id is distinct from ${house} returning hidden`
  // Someone whose address is hidden stays hidden after a move.
  const hidden = left.some((home) => home.hidden)
  if (house) {
    await sql`insert into residence ${sql({ personId: person, houseId: house, hidden })} on conflict do nothing`
  }
}

export const deletePerson = action(
  z.object({ id: z.uuid() }),
  async (sql, { id }) => {
    const visits = await openVisits(sql, id)
    one(await sql`delete from person where id = ${id} returning id`)
    await sql`insert into access_log (action) values ('delete')`
    return visits
  },
  syncCalendars,
)

export const addNote = action(z.object({ personId: z.uuid(), body: z.string().trim().min(1) }), async (sql, note) => {
  await sql`insert into note ${sql(note)}`
})

export type Absentee = {
  id: string
  name: string | null
  weeksAway: number
  weeksPresent: number
  phone: string | null
  visitors: { id: string; name: string }[]
}

export const listAbsent = action(
  z.void(),
  (sql) => sql<Absentee[]>`
  select p.id, p.name, extract(day from now() - v.last_attended)::int / 7 as weeks_away,
    (select count(distinct date_trunc('week', g.starts_at at time zone c.timezone))::int from attendance a join gathering g on g.id = a.gathering_id
     where a.person_id = p.id and g.starts_at > v.last_attended - interval '13 weeks') as weeks_present,
    (select v.value #>> '{}' from field_value v join field f on f.id = v.field_id
     where v.person_id = p.id and f.type = 'phone' and not f.archived order by f.position limit 1) as phone,
    coalesce((select json_agg(json_build_object('id', user_id, 'name', u.name)) from assignment a join staff u using (user_id)
     where a.person_id = p.id and a.completed_at is null), '[]') as visitors
  from absentee v join person p on p.id = v.person_id join church c on c.id = p.church_id
  order by v.last_attended desc`,
)

export const snoozeAbsence = action(
  z.object({ personId: z.uuid(), weeks: z.int().min(1).max(52) }),
  async (sql, { personId, weeks }) => {
    one(
      await sql`update person set absence_snoozed_until = current_date + ${weeks * 7}::int where id = ${personId} returning id`,
    )
  },
)
