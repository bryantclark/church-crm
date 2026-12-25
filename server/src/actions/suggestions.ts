import { z } from 'zod'
import { action } from '../action.ts'
import { addressLine } from './houses.ts'

export type Suggestion = {
  batchId: string
  action: 'look' | 'visit' | 'route' | 'meet'
  reason: string
  createdAt: Date
  people: { id: string; personId: string; name: string | null; address: string | null }[]
}

/** What the user's assistant has proposed and they have not decided on yet. */
export const listSuggestions = action(
  z.object({ batchId: z.uuid().optional() }).default({}),
  (sql, { batchId }) => sql<Suggestion[]>`
  select s.batch_id, s.action, s.reason, min(s.created_at) as created_at,
    json_agg(json_build_object('id', s.id, 'personId', p.id, 'name', p.name, 'address', h.address) order by p.name) as people
  from suggestion s join person p on p.id = s.person_id
  left join lateral (
    select ${addressLine(sql)} as address from residence r join house h on h.id = r.house_id
    where r.person_id = p.id limit 1) h on true
  where s.decided_at is null and (${batchId ?? null}::uuid is null or s.batch_id = ${batchId ?? null})
    and (s.action <> 'look' or ${batchId !== undefined})
  group by s.batch_id, s.action, s.reason order by created_at desc`,
)

export const settleSuggestions = action(z.object({ ids: z.array(z.uuid()) }), async (sql, { ids }) => {
  await sql`update suggestion set decided_at = now() where id = any (${ids}::uuid[])`
})
