import { readFile } from 'node:fs/promises'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import postgres from 'postgres'
import { z } from 'zod'
import { Refused, type Action } from './action.ts'
import * as actions from './actions/index.ts'
import { auth } from './auth.ts'
import { feed, finishGoogle } from './calendar.ts'
import { appDb, as } from './db.ts'
import { env } from './env.ts'
import { claudePanelHost, handleMcp } from './mcp.ts'

export const app = new Hono()
const isProduction = process.env.NODE_ENV === 'production'

app.use(async (c, next) => {
  await next()
  c.header('X-Content-Type-Options', 'nosniff')
  c.header('Referrer-Policy', 'same-origin')
  c.header('Content-Security-Policy', `frame-ancestors https://${claudePanelHost} https://claude.ai`)
})
if (!isProduction) app.use('/api/*', cors({ origin: (origin) => origin, exposeHeaders: ['set-auth-token'] }))

app.on(['GET', 'POST'], ['/api/auth/*', '/.well-known/*'], (c) => auth.handler(c.req.raw))

app.post('/api/:action', async (c) => {
  const name = c.req.param('action')
  const found = Object.hasOwn(actions, name) && actions[name as keyof typeof actions]
  if (!found || !('run' in found)) return c.json({ error: 'No such action.' }, 404)
  // Only the token header counts. Ignoring cookies means another website cannot act as the user.
  const session = await auth.api.getSession({
    headers: new Headers({ authorization: c.req.header('authorization') ?? '' }),
  })
  if (!session) return c.json({ error: 'Please sign in.' }, 401)
  const { input, run, after } = found as Action
  const who = {
    user: session.user.id,
    church: z.uuid().safeParse(c.req.header('x-church')).data,
    viewAs: actions.role.safeParse(c.req.header('x-view-as')).data,
  }
  const body = await c.req.text()
  const result = await as(who, (sql) => run(sql, input.parse(body ? JSON.parse(body) : undefined), who))
  after?.(who).catch((error) => console.error(`${name}: ${error.message}`))
  return c.json(result ?? null)
})

app.onError((error, c) => {
  if (error instanceof z.ZodError) return c.json({ error: z.prettifyError(error) }, 400)
  if (error instanceof SyntaxError) return c.json({ error: 'That request was not valid.' }, 400)
  if (error instanceof Refused) return c.json({ error: error.message }, 403)
  if (error instanceof postgres.PostgresError) {
    if (error.code === '42501') return c.json({ error: new Refused().message }, 403)
    if (error.code === 'P0001') return c.json({ error: error.message }, 400)
    if (error.code === '23505') return c.json({ error: 'That already exists.' }, 409)
    if (error.code.startsWith('23') || error.code.startsWith('22'))
      return c.json({ error: 'That could not be saved.' }, 400)
  }
  console.error(error)
  return c.json({ error: 'Something went wrong.' }, 500)
})

app.all('/mcp', (c) => handleMcp(c.req.raw))
app.use('/panel/*', cors({ origin: '*' }))
app.get('/panel/app-with-deps.js', async (c) =>
  c.body(await readFile(new URL(import.meta.resolve('@modelcontextprotocol/ext-apps/app-with-deps')), 'utf8'), 200, {
    'Content-Type': 'text/javascript',
  }),
)
app.get('/panel/panel.js', async (c) =>
  c.body(await readFile(new URL('../panel/panel.js', import.meta.url), 'utf8'), 200, {
    'Content-Type': 'text/javascript',
  }),
)

app.get('/calendar/google', async (c) => {
  await finishGoogle(c.req.query('code') ?? '', c.req.query('state') ?? '')
  return c.redirect('/settings')
})
app.get('/calendar/:file{[0-9a-f-]{36}\\.ics}', async (c) =>
  c.body(await feed(c.req.param('file').slice(0, 36)), 200, { 'Content-Type': 'text/calendar; charset=utf-8' }),
)

const web = { root: new URL('../../app/dist', import.meta.url).pathname }
app.get('*', serveStatic(web), serveStatic({ ...web, path: 'index.html' }))

if (import.meta.main) {
  serve({ fetch: app.fetch, port: env.PORT }, () => console.log(`Church Cards is running at ${env.URL}`))
  const purge = () => appDb`select purge()`.catch((error) => console.error(`purge: ${error.message}`))
  purge()
  setInterval(purge, 86_400_000)
}
