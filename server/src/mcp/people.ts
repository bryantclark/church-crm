import { registerAppTool } from '@modelcontextprotocol/ext-apps/server'
import { z } from 'zod'
import { one } from '../action.ts'
import { syncCalendar } from '../calendar.ts'
import { changes, data, opensPanel, page, readOnly, type Context } from './tools.ts'

const ticketList = z.array(z.string()).min(1).max(50).describe('Tickets from list_people')
const booking = z.object({
  ticket: z.string(),
  startsAt: z.iso.datetime({ offset: true }).describe('Start time with a time zone, such as 2027-05-20T14:00:00-04:00'),
})

export function registerPeople(context: Context) {
  registerPatterns(context)
  registerSuggestions(context)
  registerBooking(context)
}

function registerPatterns({ server, query }: Context) {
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
      data(
        await query(
          (sql) => sql`
    with habit (name, rank) as (values ('never', 0), ('now and then', 1), ('about half', 2), ('most weeks', 3))
    select ticket, status, weeks_away, recent, before, handled from ai_people()
    join habit r on r.name = recent join habit b on b.name = before
    where (${minWeeksAway} = 0 or weeks_away >= ${minWeeksAway}) and (${!slippingOnly} or r.rank < b.rank)
      and (${includeHandled} or not handled)
    order by b.rank - r.rank desc, weeks_away desc nulls last, ticket limit ${limit}`,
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
    async () => data(await query((sql) => sql`select week::text, people from ai_attendance()`)),
  )

  server.registerTool(
    'travel_times',
    {
      title: 'Travel times',
      description:
        'Rough driving minutes between people, in steps of 5. Use it to group visits. ' +
        'Anyone missing from the answer has no address on file or has asked to keep it private.',
      inputSchema: z.object({ tickets: ticketList }),
      annotations: readOnly,
    },
    async ({ tickets }) => data(await query((sql) => sql`select * from ai_travel(${tickets}::text[])`)),
  )
}

function registerSuggestions({ server, query }: Context) {
  const suggest = async (action: string, tickets: string[], reason: string) => {
    const batch = await query(
      (sql) => sql<{ id: string }[]>`
      select ai_suggest(${action}::suggestion_action, ${tickets}::text[], ${reason}) as id`,
    )
    return page('Shown to the user at', `/suggestions/${one(batch).id}`)
  }

  registerAppTool(
    server,
    'show_people',
    {
      title: 'Show people',
      description: 'Shows the user who these people are, with their cards. You will not see the names.',
      inputSchema: z.object({ tickets: ticketList }),
      annotations: changes,
      _meta: opensPanel,
    },
    ({ tickets }) => suggest('look', tickets, ''),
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
        tickets: ticketList,
        reason: z
          .string()
          .max(300)
          .describe('One plain sentence for the user, such as "Came most weeks until October"'),
      }),
      annotations: changes,
      _meta: opensPanel,
    },
    ({ action, tickets, reason }) => suggest(action, tickets, reason),
  )
}

function registerBooking({ server, query, who }: Context) {
  registerAppTool(
    server,
    'book_visits',
    {
      title: 'Book visits',
      description:
        "Books visits for the user and adds them to the user's calendar. Check the user's calendar for free time " +
        'and call travel_times first. Allow 45 minutes a visit plus travel. Booking the same person again moves the visit.',
      inputSchema: z.object({ visits: z.array(booking).min(1).max(20) }),
      annotations: { ...changes, idempotentHint: true },
      _meta: opensPanel,
    },
    async ({ visits }) => {
      const tickets = visits.map(({ ticket }) => ticket)
      const times = visits.map(({ startsAt }) => startsAt)
      await query((sql) => sql`select ai_book(${tickets}::text[], ${times}::timestamptz[])`)
      const synced = await syncCalendar(who).then(
        () => true,
        () => false,
      )
      const warning = synced ? '' : ' The calendar could not be updated, so ask the user to check it.'
      return page(`Booked ${visits.length}.${warning}`, '/visits')
    },
  )
}
