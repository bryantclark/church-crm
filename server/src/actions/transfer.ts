import { z } from 'zod'
import { action, one } from '../action.ts'
import { answersInput, saveAnswers, type AnswerValue } from './answers.ts'
import type { Field } from './fields.ts'
import { addressInput, saveHouse } from './houses.ts'
import type { Status } from './people.ts'

/** The app turns a spreadsheet into these rows. The whole import succeeds or none of it does. */
export const importPeople = action(
  z.object({
    rows: z
      .array(
        z.object({
          name: z.string().trim().min(1),
          status: z.enum(['visitor', 'regular', 'member']).default('member'),
          address: addressInput.optional(),
          answers: answersInput.default({}),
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
      if (address) {
        await sql`insert into residence (person_id, house_id) values (${id}, ${await saveHouse(sql, address)})`
      }
      await saveAnswers(sql, 'person', id, answers)
    }
    await sql`insert into access_log (action) values ('import')`
    return { added: rows.length }
  },
)

type Row = Record<string, unknown>
/** Every table, with types for the columns the app reads. */
type Everything = {
  person: (Row & { id: string; name: string | null; status: Status })[]
  house: (Row & z.infer<typeof addressInput> & { id: string })[]
  residence: (Row & { personId: string; houseId: string })[]
  field: (Row & Pick<Field, 'id' | 'name' | 'appliesTo'>)[]
  field_value: (Row & { personId: string | null; fieldId: string; value: AnswerValue })[]
} & Record<(typeof others)[number], Row[]>

const others = [
  'church',
  'staff',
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

/** Everything the church has, as far as this user can see it, keyed by table name. */
export const exportAll = action(z.void(), async (sql) => {
  one(await sql`select where has_role('pastor')`)
  await sql`insert into access_log (action) values ('export')`
  const tables = ['person', 'house', 'residence', 'field', 'field_value', ...others]
  const everything: Record<string, Row[]> = {}
  for (const table of tables) {
    const rows = await sql<{ row: Row }[]>`select to_jsonb(t) as row from ${sql(table)} t`
    everything[table] = rows.map(({ row }) => row)
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The columns come from db/schema.sql, which types cannot see.
  return everything as Everything
})
