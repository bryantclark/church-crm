import { createHash } from 'node:crypto'
import { requireMcpAuth } from '@better-auth/mcp'
import { registerAppResource, registerAppTool, RESOURCE_MIME_TYPE } from '@modelcontextprotocol/ext-apps/server'
import { createMcpHandler, McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'
import { fieldType } from './actions/fields.ts'
import { auth, mcpResource } from './auth.ts'
import { syncCalendar } from './calendar.ts'
import { aiDb, as, type Sql, type Who } from './db.ts'
import { env } from './env.ts'

const panel = 'ui://church-cards/panel'
/** Claude shows panels from this address, worked out from ours so it never changes. */
export const claudePanelHost = `${createHash('sha256').update(mcpResource).digest('hex').slice(0, 32)}.claudemcpcontent.com`

const tickets = z.array(z.string()).min(1).max(50).describe('Tickets from list_people')
const text = (value: unknown) => ({
  content: [{ type: 'text' as const, text: typeof value === 'string' ? value : JSON.stringify(value) }],
})
/** Opens a page of the app beside the chat. The page signs in by itself, so no names pass through here. */
const page = (message: string, path: string) => ({
  ...text(`${message} ${env.URL}${path}`),
  structuredContent: { url: `${env.URL}${path}` },
})

const instructions = `Church Cards keeps contact cards, attendance and visits for a church. To protect members, \
you see a ticket such as P3f9a0c21b7de in place of each person. You cannot look up a name, and tickets change daily, \
so list people again if one stops working. The user sees real names in the page that show_people and suggest open. \
When you mention someone, show them instead of reading out a ticket, and describe them by their pattern. \
Look for people whose attendance is slipping, not only those already away, and skip anyone marked handled. You can also write the surveys volunteers use on outings.`

function createServer(who: Who, isClaude: boolean) {
  const server = new McpServer({ name: 'church-cards', title: 'Church Cards', version: '1.0.0' }, { instructions })
  const query = <T>(work: (sql: Sql) => Promise<T>) => as(who, work, aiDb)
  const readOnly = { readOnlyHint: true, openWorldHint: false }
  const changes = { readOnlyHint: false, destructiveHint: false, openWorldHint: false }
  const ui = { ui: { resourceUri: panel } }

  server.registerTool(
    'list_people',
    {
      title: 'List people',
      description:
        'Lists people with how often they came in the last 13 weeks (recent) and the 13 before that (before), ' +
        'and how many weeks they have been away. weeksAway stops at 13 and is null for someone who has never attended. ' +
        'handled means someone is already visiting them, the user chose to wait, or they were suggested lately.',
      inputSchema: z.object({
        minWeeksAway: z.int().min(0).max(13).default(0),
        slippingOnly: z.boolean().default(false).describe('Only people who come less often than they used to'),
        includeHandled: z.boolean().default(false),
        limit: z.int().min(1).max(200).default(50),
      }),
      annotations: readOnly,
    },
    async ({ minWeeksAway, slippingOnly, includeHandled, limit }) =>
      text(
        await query(
          (sql) => sql`
    with habit (name, rank) as (values ('never', 0), ('now and then', 1), ('about half', 2), ('most weeks', 3))
    select ticket, status, weeks_away, recent, before, handled from ai_people()
    join habit r on r.name = recent join habit b on b.name = before
    where (${minWeeksAway} = 0 or weeks_away >= ${minWeeksAway}) and (${!slippingOnly} or r.rank < b.rank)
      and (${includeHandled} or not handled)
    order by b.rank - r.rank desc, weeks_away desc nulls last limit ${limit}`,
        ),
      ),
  )

  server.registerTool(
    'attendance_totals',
    {
      title: 'Attendance totals',
      description: 'How many people came each week for the last 26 weeks. Weeks with fewer than 5 people show null.',
      inputSchema: z.object({}),
      annotations: readOnly,
    },
    async () => text(await query((sql) => sql`select week::text, people from ai_attendance()`)),
  )

  server.registerTool(
    'travel_times',
    {
      title: 'Travel times',
      description:
        'Rough driving minutes between people, in steps of 5. Use it to group visits. ' +
        'Anyone missing from the answer has no address on file or has asked to keep it private.',
      inputSchema: z.object({ tickets }),
      annotations: readOnly,
    },
    async ({ tickets }) => text(await query((sql) => sql`select * from ai_travel(${tickets}::text[])`)),
  )

  registerAppTool(
    server,
    'show_people',
    {
      title: 'Show people',
      description: 'Shows the user who these people are, with their cards. You will not see the names.',
      inputSchema: z.object({ tickets }),
      annotations: changes,
      _meta: ui,
    },
    async ({ tickets }) => suggest('look', tickets, ''),
  )

  registerAppTool(
    server,
    'suggest',
    {
      title: 'Suggest',
      description:
        'Proposes something for the user to approve: "visit" to ask someone to visit these people, ' +
        '"route" to plan a trip to see them all, or "meet" to find a meeting place close to them. Nothing happens until ' +
        'the user approves it.',
      inputSchema: z.object({
        action: z.enum(['visit', 'route', 'meet']),
        tickets,
        reason: z
          .string()
          .max(300)
          .describe('One plain sentence for the user, such as "Came most weeks until October"'),
      }),
      annotations: changes,
      _meta: ui,
    },
    async ({ action, tickets, reason }) => suggest(action, tickets, reason),
  )

  registerAppTool(
    server,
    'book_visits',
    {
      title: 'Book visits',
      description:
        "Books visits for the user and adds them to the user's calendar. Check the user's calendar for free time " +
        'and call travel_times first. Allow 45 minutes a visit plus travel. Booking the same person again moves the visit.',
      inputSchema: z.object({
        visits: z
          .array(
            z.object({
              ticket: z.string(),
              startsAt: z.iso
                .datetime({ offset: true })
                .describe('Start time with a time zone, such as 2027-05-20T14:00:00-04:00'),
            }),
          )
          .min(1)
          .max(20),
      }),
      annotations: { ...changes, idempotentHint: true },
      _meta: ui,
    },
    async ({ visits }) => {
      await query(
        (sql) =>
          sql`select ai_book(${visits.map((v) => v.ticket)}::text[], ${visits.map((v) => v.startsAt)}::timestamptz[])`,
      )
      const synced = await syncCalendar(who).then(
        () => true,
        () => false,
      )
      return page(
        `Booked ${visits.length}.${synced ? '' : ' The calendar could not be updated, so ask the user to check it.'}`,
        '/visits',
      )
    },
  )

  server.registerTool(
    'list_surveys',
    {
      title: 'List surveys',
      description:
        'Lists the surveys volunteers fill in at the door, with their questions. Answers are never included.',
      inputSchema: z.object({}),
      annotations: readOnly,
    },
    async () => text(await query((sql) => sql`select * from ai_surveys()`)),
  )

  registerAppTool(
    server,
    'save_survey',
    {
      title: 'Save survey',
      description:
        'Creates a survey for outings, or changes one when given its id. Questions replace the ones it had, in this ' +
        'order, so include those to keep. A question worded exactly as before keeps its past answers and choices. ' +
        "Keep surveys short, since volunteers fill them in while standing at a door. Never put a person's name in one.",
      inputSchema: z.object({
        id: z.uuid().optional().describe('From list_surveys. Leave out to create a new survey'),
        name: z.string().trim().min(1).max(80),
        questions: z
          .array(
            z
              .object({
                question: z.string().trim().min(1).max(120),
                type: fieldType,
                choices: z
                  .array(z.string().trim().min(1).max(60))
                  .max(20)
                  .default([])
                  .describe('Only for choice and multi_choice'),
              })
              .refine(
                ({ type, choices }) => type.endsWith('choice') === choices.length > 0,
                'Give choices for choice and multi_choice, and only for those',
              ),
          )
          .min(1)
          .max(20)
          .refine((all) => new Set(all.map(({ question }) => question)).size === all.length, 'Ask each question once'),
      }),
      annotations: { ...changes, destructiveHint: true },
      _meta: ui,
    },
    async ({ id = null, name, questions }) => {
      const [row] = await query(
        (sql) => sql<{ survey: string }[]>`
      select ai_save_survey(${id}, ${name}, ${sql.json(questions)}) as survey`,
      )
      return page('Saved. The user can see it and pick it for an outing at', `/fields?survey=${row!.survey}`)
    },
  )

  async function suggest(action: string, tickets: string[], reason: string) {
    const [row] = await query(
      (sql) => sql<{ batch: string }[]>`
      select ai_suggest(${action}::suggestion_action, ${tickets}::text[], ${reason}) as batch`,
    )
    return page('Shown to the user at', `/suggestions/${row!.batch}`)
  }

  registerAppResource(server, 'Church Cards', panel, {}, () => ({
    contents: [
      {
        uri: panel,
        mimeType: RESOURCE_MIME_TYPE,
        text: `<!doctype html><meta charset="utf-8"><title>Church Cards</title>
<style>html,body{height:100%;margin:0;font:16px system-ui}iframe{width:100%;height:100%;min-height:560px;border:0;display:block}
button{margin:24px;padding:14px 22px;border:0;border-radius:24px;background:#1f62c9;color:#fff;font:600 16px system-ui}</style>
<script type="module" src="${env.URL}/panel/panel.js"></script>`,
        _meta: {
          ui: {
            csp: { frameDomains: [env.URL], resourceDomains: [env.URL] },
            ...(isClaude && { domain: claudePanelHost, preferredDisplayMode: 'fullscreen' }),
          },
        },
      },
    ],
  }))

  return server
}

export const handleMcp = requireMcpAuth(
  auth,
  async (request, claims) => {
    const user = claims.sub!
    const [found] = await as({ user }, (sql) => sql<{ church: string | null }[]>`select ai_church() as church`, aiDb)
    if (!found?.church)
      return Response.json({ error: 'A pastor needs to turn on assistants in Church Cards first.' }, { status: 403 })
    const who = { user, church: found.church }
    return createMcpHandler(() => createServer(who, String(claims.azp).includes('claude.ai'))).fetch(request)
  },
  { resource: mcpResource },
)
