import { z } from 'zod'
import { action, one } from '../action.ts'

const target = z.enum(['person', 'house', 'visit'])
export const fieldType = z.enum([
  'text',
  'long_text',
  'number',
  'date',
  'phone',
  'email',
  'checkbox',
  'choice',
  'multi_choice',
])
const viewer = z.enum(['pastor', 'admin', 'visitation', 'outreach'])

export type Field = {
  id: string
  appliesTo: z.infer<typeof target>
  name: string
  type: z.infer<typeof fieldType>
  options: string[]
  visibleTo: z.infer<typeof viewer>[]
  position: number
}

export const listFields = action(
  z.void(),
  (sql) => sql<Field[]>`
  select id, applies_to::text, name, type::text, options, visible_to::text[], position
  from field where not archived order by applies_to, position, name`,
)

export const saveField = action(
  z.object({
    id: z.uuid().optional(),
    appliesTo: target,
    name: z.string().trim().min(1),
    type: fieldType,
    options: z.array(z.string().trim().min(1)).default([]),
    visibleTo: z.array(viewer),
  }),
  async (sql, { id, appliesTo, name, type, options, visibleTo }) =>
    one(
      id
        ? await sql<{ id: string }[]>`
            update field set name = ${name}, type = ${type}, options = ${options}, visible_to = ${visibleTo}::staff_role[]
            where id = ${id} returning id`
        : await sql<{ id: string }[]>`
            insert into field (applies_to, name, type, options, visible_to, position)
            values (${appliesTo}, ${name}, ${type}, ${options}, ${visibleTo}::staff_role[],
              (select coalesce(max(position), 0) + 1 from field where applies_to = ${appliesTo}))
            returning id`,
    ),
)

/** Archiving hides a field and keeps its answers. */
export const archiveField = action(z.object({ id: z.uuid() }), async (sql, { id }) => {
  one(await sql`update field set archived = true where id = ${id} returning id`)
})
