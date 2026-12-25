import { z } from 'zod'
import { action, one } from '../action.ts'
import { saveAnswers } from './answers.ts'
import { addressInput, saveHouse } from './houses.ts'

/** The app turns a spreadsheet into these rows. The whole import succeeds or none of it does. */
export const importPeople = action(
  z.object({
    rows: z
      .array(
        z.object({
          name: z.string().trim().min(1),
          status: z.enum(['visitor', 'regular', 'member']).default('member'),
          address: addressInput.optional(),
          answers: z.record(z.uuid(), z.json()).default({}),
        }),
      )
      .min(1)
      .max(5000),
  }),
  async (sql, { rows }) => {
    for (const { name, status, address, answers } of rows) {
      const { id } = one(
        await sql<{ id: string }[]>`insert into person (name, status) values (${name}, ${status}) returning id`,
      )
      if (address)
        await sql`insert into residence (person_id, house_id) values (${id}, ${await saveHouse(sql, address)})`
      await saveAnswers(sql, 'person', id, answers)
    }
    await sql`insert into access_log (action) values ('import')`
    return { added: rows.length }
  },
)

/** Everything the church has, as far as this user can see it, keyed by table name. */
export const exportAll = action(z.void(), async (sql) => {
  one(await sql`select where has_role('pastor')`)
  await sql`insert into access_log (action) values ('export')`
  const tables = [
    'church',
    'person',
    'house',
    'residence',
    'field',
    'field_value',
    'note',
    'assignment',
    'gathering',
    'attendance',
    'form',
    'form_field',
    'outing',
    'outing_house',
    'outing_volunteer',
    'visit',
  ] as const
  const everything = {} as Record<(typeof tables)[number], Record<string, unknown>[]>
  for (const table of tables)
    everything[table] = (
      await sql<{ row: Record<string, unknown> }[]>`select to_jsonb(t) as row from ${sql(table)} t`
    ).map(({ row }) => row)
  return everything
})
