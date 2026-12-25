import { requireMcpAuth } from '@better-auth/mcp'
import { createMcpHandler, McpServer } from '@modelcontextprotocol/server'
import { auth, mcpResource } from '../auth.ts'
import { aiDb, as, type Sql, type Who } from '../db.ts'
import { registerPanel } from './panel.ts'
import { registerPeople } from './people.ts'
import { registerSurveys } from './surveys.ts'

const instructions = `Church Cards keeps contact cards, attendance and visits for a church. To protect members, \
you see a ticket such as P3f9a0c21b7de in place of each person. You cannot look up a name, and tickets change daily, \
so list people again if one stops working. The user sees real names in the page that show_people and suggest open. \
When you mention someone, show them instead of reading out a ticket, and describe them by their pattern. \
Look for people whose attendance is slipping, not only those already away, and skip anyone marked handled. \
You can also write the surveys volunteers use on outings.`

function createServer(who: Who, isClaude: boolean) {
  const server = new McpServer({ name: 'church-cards', title: 'Church Cards', version: '1.0.0' }, { instructions })
  const context = { server, who, query: <T>(work: (sql: Sql) => Promise<T>) => as(who, work, aiDb) }
  registerPeople(context)
  registerSurveys(context)
  registerPanel(server, isClaude)
  return server
}

export const handleMcp = requireMcpAuth(
  auth,
  async (request, claims) => {
    const user = claims.sub ?? ''
    const [found] = await as({ user }, (sql) => sql<{ church: string | null }[]>`select ai_church() as church`, aiDb)
    if (!found?.church) return Response.json({ error: 'A pastor needs to turn on assistants first.' }, { status: 403 })
    const who = { user, church: found.church }
    return createMcpHandler(() => createServer(who, String(claims['azp']).includes('claude.ai'))).fetch(request)
  },
  { resource: mcpResource },
)
