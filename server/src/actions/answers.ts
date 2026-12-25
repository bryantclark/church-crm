import { z } from 'zod'
import type { Sql } from '../db.ts'
import type { Field } from './fields.ts'

const answer = z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]).nullable()
export type AnswerValue = z.infer<typeof answer>
export type Answer = Pick<Field, 'id' | 'name' | 'type' | 'options' | 'visibleTo'> & { value: AnswerValue }

/** Answers by field. An empty one removes the answer. */
export const answersInput = z.record(z.uuid(), answer)

type Card = 'person' | 'house' | 'outing'

/** Every field this user may see on a card, with its answer or null. */
export const answers = (sql: Sql, card: Card, id: string) => sql<Answer[]>`
  select f.id, f.name, f.type::text, f.options, f.visible_to::text[], v.value
  from field f left join field_value v on v.field_id = f.id and v.${sql(`${card}Id`)} = ${id}
  where not f.archived and f.applies_to = ${card === 'outing' ? 'visit' : card}
    and f.visible_to && (select my_roles())
  order by f.position, f.name`

export async function saveAnswers(sql: Sql, card: Card, id: string, values: z.infer<typeof answersInput>) {
  const column = sql(`${card}Id`)
  for (const [field, value] of Object.entries(values)) {
    await sql`delete from field_value where field_id = ${field} and ${column} = ${id}`
    if (value !== null && value !== '' && !(Array.isArray(value) && !value.length)) {
      await sql`insert into field_value (field_id, ${column}, value) values (${field}, ${id}, ${sql.json(value)})`
    }
  }
}
