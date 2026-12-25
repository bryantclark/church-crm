import { readFile } from 'node:fs/promises'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { cors } from 'hono/cors'
import { PostgresError } from 'postgres'
import { z } from 'zod'
import { isAction, Refused, type Action } from './action.ts'
import * as actions from './actions/index.ts'
import { auth } from './auth.ts'
import { backToApp, feed } from './calendar.ts'
import { appDb, as } from './db.ts'
import { env } from './env.ts'
import { handleMcp } from './mcp/index.ts'
import { claudePanelHost } from './mcp/panel.ts'

export const app = new Hono()

const registry = new Map<string, Action>()
for (const [name, value] of Object.entries(actions)) {
  if (isAction(value)) registry.set(name, value)
}

const logAs = (task: string) => (error: Error) => console.error(`${task}: ${error.message}`)

app.use(async (c, next) => {
  await next()
  c.header('X-Content-Type-Options', 'nosniff')
  c.header('Referrer-Policy', 'same-origin')
  c.header(
    'Content-Security-Policy',
    `frame-ancestors https://${claudePanelHost} https://claude.ai; script-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'self'`,
  )
  if (env.URL.startsWith('https:')) c.header('Strict-Transport-Security', 'max-age=31536000')
})
if (process.env['NODE_ENV'] !== 'production') {
  app.use('/api/*', cors({ origin: (origin) => origin, exposeHeaders: ['set-auth-token'] }))
}

/** Keeps a huge request from using up the server's memory. Only a spreadsheet needs much room. */
const limit = (maxSize: number) =>
  bodyLimit({ maxSize, onError: (c) => c.json({ error: 'That is too large to send.' }, 413) })
app.use('/api/auth/*', limit(100_000))
app.use('/mcp', limit(100_000))
app.use(limit(10_000_000))

app.on(['GET', 'POST'], ['/api/auth/*', '/.well-known/*'], (c) => auth.handler(c.req.raw))

app.post('/api/:action', async (c) => {
  const name = c.req.param('action')
  const found = registry.get(name)
  if (!found) return c.json({ error: 'No such action.' }, 404)
  // Only the token header counts. Ignoring cookies means another website cannot act as the user.
  const headers = new Headers({ authorization: c.req.header('authorization') ?? '' })
  const session = await auth.api.getSession({ headers })
  if (!session) return c.json({ error: 'Please sign in.' }, 401)
  const { input, run, after } = found
  const who = {
    user: session.user.id,
    church: z.uuid().safeParse(c.req.header('x-church')).data,
    viewAs: actions.role.safeParse(c.req.header('x-view-as')).data,
  }
  const body = await c.req.text()
  const result = await as(who, (sql) => run(sql, input.parse(body ? JSON.parse(body) : undefined), who))
  after?.(who, result).catch(logAs(name))
  return c.json(result ?? null)
})

app.onError((error, c) => {
  const [status, message] = explain(error)
  if (status === 500) console.error(error)
  return c.json({ error: message }, status)
})

/** What to tell the user, without repeating anything the database said about someone else's data. */
function explain(error: Error): [400 | 403 | 409 | 500, string] {
  if (error instanceof z.ZodError) return [400, z.prettifyError(error)]
  if (error instanceof SyntaxError) return [400, 'That request was not valid.']
  if (error instanceof Refused) return [403, error.message]
  if (error instanceof PostgresError) {
    if (error.code === '42501') return [403, new Refused().message]
    if (error.code === 'P0001') return [400, error.message]
    if (error.code === '23505') return [409, 'That already exists.']
    if (/^2[23]/.test(error.code)) return [400, 'That could not be saved.']
  }
  return [500, 'Something went wrong.']
}

app.all('/mcp', (c) => handleMcp(c.req.raw))
app.use('/panel/*', cors({ origin: '*' }))
const script = (path: string) => async () =>
  new Response(await readFile(new URL(path), 'utf8'), { headers: { 'Content-Type': 'text/javascript' } })
app.get('/panel/panel.js', script(import.meta.resolve('../panel/panel.js')))
app.get('/panel/app-with-deps.js', script(import.meta.resolve('@modelcontextprotocol/ext-apps/app-with-deps')))

app.get('/calendar/google', (c) => {
  const { code, state = '' } = c.req.query()
  // Without a code, they chose not to connect it.
  return c.redirect(code ? backToApp(code, state) : '/settings')
})
app.get('/calendar/:file{[0-9a-f-]{36}\\.ics}', async (c) =>
  c.body(await feed(c.req.param('file').slice(0, 36)), 200, { 'Content-Type': 'text/calendar; charset=utf-8' }),
)

const web = { root: new URL('../../app/dist', import.meta.url).pathname }
app.get('*', serveStatic(web), serveStatic({ ...web, path: 'index.html' }))

/** Deletes what the church asked not to keep, such as contacts nobody has seen for a year. */
const purge = () => appDb`select purge()`.catch(logAs('purge'))

if (import.meta.main) {
  serve({ fetch: app.fetch, port: env.PORT }, () => console.info(`Church Cards is running at ${env.URL}`))
  setInterval(() => void purge(), 86_400_000)
  void purge()
}
