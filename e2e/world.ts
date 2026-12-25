import { execFileSync, spawn, type ChildProcess } from 'node:child_process'

/** Starts the real server on a fresh database and fills in a made-up church. Expects a local Postgres with postgres/postgres. */
export async function makeWorld(port: number, show = false) {
  const database = `church_cards_e2e_${port}`
  const url = `http://localhost:${port}`
  const admin = { ...process.env, PGHOST: 'localhost', PGUSER: 'postgres', PGPASSWORD: 'postgres' }
  execFileSync('dropdb', ['--if-exists', '--force', database], { env: admin, stdio: 'pipe' })
  execFileSync('../db/create.sh', [database], { env: admin, stdio: 'pipe' })
  // A neighborhood of invented streets, 60 feet between houses.
  execFileSync(
    'psql',
    [
      '-qd',
      database,
      '-c',
      `
    insert into address_point (address, city, state, zip, location)
    select (300 + n * 2 + side) || ' ' || street || ' St', 'Fairview', 'OH', '45000',
      st_point(-84.1900 + n * 0.00021, 39.7600 - row * 0.0011 + side * 0.0004, 4326)
    from unnest(array['Birch', 'Alder', 'Linden', 'Oak']) with ordinality s (street, row), generate_series(0, 19) n, generate_series(0, 1) side`,
    ],
    { env: admin },
  )

  const login = (name: string) => `postgres://${name}:${name}@localhost/${database}`
  const server: ChildProcess = spawn('node', ['src/index.ts'], {
    cwd: '../server',
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      PORT: String(port),
      URL: url,
      DATABASE_APP: login('app'),
      DATABASE_AI: login('ai'),
      DATABASE_AUTH: login('auth'),
      NODE_ENV: 'test',
    },
  })
  process.on('exit', () => server.kill())
  const codes = new Map<string, string>()
  let log = ''
  const started = new Promise<void>((resolve, reject) => {
    server.stdout!.on('data', (chunk) => {
      log += chunk
      if (show) process.stdout.write(chunk)
      for (const [, email, code] of String(chunk).matchAll(/Mail to (\S+): (\d{6})/g)) codes.set(email!, code!)
      if (log.includes('is running')) resolve()
    })
    server.on('exit', () => reject(new Error(log)))
  })
  server.stderr!.on('data', (chunk) => {
    log += chunk
  })
  await started

  const post = (path: string, body?: unknown, headers = {}) =>
    fetch(url + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: url, ...headers },
      body: JSON.stringify(body),
    })
  async function code(email: string) {
    while (!codes.has(email)) await new Promise((resolve) => setTimeout(resolve, 20))
    const found = codes.get(email)!
    codes.delete(email)
    return found
  }
  const tokens = new Map<string, Promise<string>>()
  async function newToken(email: string) {
    await post('/api/auth/email-otp/send-verification-otp', { email, type: 'sign-in' })
    const response = await post('/api/auth/sign-in/email-otp', { email, otp: await code(email) })
    return response.headers.get('set-auth-token')!
  }
  async function signIn(email: string, church?: string) {
    if (!tokens.has(email)) tokens.set(email, newToken(email))
    const token = await tokens.get(email)!
    const call = async (action: string, input?: unknown): Promise<any> => {
      const result = await post(`/api/${action}`, input, {
        authorization: `Bearer ${token}`,
        ...(church && { 'x-church': church }),
      })
      if (!result.ok) throw new Error(`${action}: ${await result.text()}`)
      return result.json()
    }
    return { token, call }
  }
  return { url, code, signIn, stop: () => server.kill() }
}

export type World = Awaited<ReturnType<typeof makeWorld>>
export const days = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString()

/** Everyone here is invented. Weeks lists how long ago each person last came, and how often before that. */
const people = [
  ['Arlene Buckner', 'member', '319 Linden St', 0, 13],
  ['Harold Bright', 'member', '324 Alder St', 0, 12],
  ['Denise Pell', 'member', '307 Oak St', 0, 12],
  ['Hector Ruiz', 'member', '331 Alder St', 0, 12],
  ['Ines Ruiz', 'member', '331 Alder St', 0, 12],
  ['Thomas Adeyemi', 'member', '331 Birch St', 5, 9],
  ['Mabel Stroud', 'member', '324 Birch St', 4, 11],
  ['Owen Fairley', 'regular', '306 Alder St', 0, 10],
  ['Priya Raman', 'regular', '300 Linden St', 0, 10],
  ['Caleb Morrow', 'regular', '325 Oak St', 0, 8],
  ['Nora Whitfield', 'regular', '318 Linden St', 1, 8],
  ['Beth Kowalczyk', 'regular', '330 Oak St', 6, 5],
  ['Simone Carter', 'visitor', '325 Linden St', 2, 2],
  ['Andre Lyle', 'visitor', '307 Alder St', 1, 3],
  ['Dana Whitcomb', 'visitor', null, 3, 1],
] as const

export async function fillChurch(world: World) {
  const { call: first } = await world.signIn('samuel@example.com')
  const { id: church } = await first('createChurch', { name: 'Fairview Chapel', pastor: 'Samuel Okafor' })
  const { call, token } = await world.signIn('samuel@example.com', church)
  await call('saveChurch', { address: '340 Oak St, Fairview, OH 45000', lon: -84.1874, lat: 39.7562 })
  const staff: Record<string, string> = {}
  for (const [name, role] of [
    ['Janet Pruitt', 'admin'],
    ['Walt Hendricks', 'visitation'],
    ['Tyler Nguyen', 'attendance'],
    ['Marcy Boone', 'outreach'],
  ] as const)
    staff[role] = (
      await call('setStaff', { email: `${name.split(' ')[0]!.toLowerCase()}@example.com`, name, roles: [role] })
    ).id
  staff.pastor = (await call('listStaff')).find((one: any) => one.roles.includes('pastor')).id

  const fields: any[] = await call('listFields')
  const field = (name: string) => fields.find((one) => one.name === name).id
  const ids: Record<string, string> = {}
  for (const [index, [name, status, address]] of people.entries())
    ids[name] = (
      await call('savePerson', {
        name,
        status,
        answers: { [field('Phone')]: `555-01${10 + index}` },
        ...(address && { address: { address, city: 'Fairview', state: 'OH', zip: '45000' } }),
        ...(name === 'Nora Whitfield' && { addressHidden: true }),
      })
    ).id
  for (let week = 17; week >= 0; week--) {
    const { id: gatheringId } = await call('saveGathering', {
      name: 'Sunday morning',
      startsAt: days(week === 0 ? -0.02 : -7 * week),
    })
    if (week)
      await Promise.all(
        people
          .filter(([, , , away, often]) => week > away && week <= away + often + 1)
          .map(([name]) => call('markAttendance', { gatheringId, personId: ids[name], present: true })),
      )
  }
  await call('addNote', { personId: ids['Mabel Stroud'], body: 'Hip surgery in April. Needs rides until July.' })
  await call('assignVisit', { personId: ids['Thomas Adeyemi'], userId: staff.visitation, startsAt: days(1) })
  await call('assignVisit', { personId: ids['Simone Carter'], userId: staff.visitation })

  const outline = [
    [-84.1903, 39.7586],
    [-84.1855, 39.7586],
    [-84.1855, 39.7594],
    [-84.1903, 39.7594],
  ].map(([lon, lat]) => ({ lon, lat }))
  const houses: { id: string; address: string; lon: number; lat: number }[] = await call('housesInside', { outline })
  const [form] = await call('listForms')
  const { id: outing } = await call('saveOuting', {
    name: 'Alder Street walk',
    startsAt: days(-0.02),
    endsAt: days(0.1),
    formId: form.id,
    volunteerIds: [staff.outreach, staff.pastor],
    houseIds: houses.map(({ id }) => id),
    defaults: { [field('Handed out')]: 'Welcome booklet' },
  })
  return { church, call, token, staff, ids, houses, outing, field }
}
