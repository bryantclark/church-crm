import { execFileSync, spawn } from 'node:child_process'
import { setTimeout } from 'node:timers/promises'
import type { Role, Status } from '@church-cards/server/actions'
import type { Call } from '@church-cards/server/api'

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
  const server = spawn('node', ['src/index.ts'], {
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
    server.stdout.on('data', (chunk: Buffer) => {
      log += String(chunk)
      if (show) process.stdout.write(chunk)
      for (const [, email = '', digits = ''] of String(chunk).matchAll(/Mail to (\S+): (\d{8})/g)) {
        codes.set(email, digits)
      }
      if (log.includes('is running')) resolve()
    })
    server.on('exit', () => reject(new Error(log)))
  })
  server.stderr.on('data', (chunk: Buffer) => {
    log += String(chunk)
  })
  await started

  const post = (path: string, body?: unknown, headers = {}) =>
    fetch(url + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: url, ...headers },
      body: JSON.stringify(body),
    })
  async function code(email: string) {
    let found = codes.get(email)
    while (!found) {
      await setTimeout(20)
      found = codes.get(email)
    }
    codes.delete(email)
    return found
  }
  const tokens = new Map<string, Promise<string>>()
  async function newToken(email: string) {
    await post('/api/auth/email-otp/send-verification-otp', { email, type: 'sign-in' })
    const response = await post('/api/auth/sign-in/email-otp', { email, otp: await code(email) })
    const token = response.headers.get('set-auth-token')
    if (!token) throw new Error(await response.text())
    return token
  }
  async function signIn(email: string, church?: string) {
    const pending = tokens.get(email) ?? newToken(email)
    tokens.set(email, pending)
    const token = await pending
    const call: Call = async (action, input) => {
      const result = await post(`/api/${action}`, input, {
        authorization: `Bearer ${token}`,
        ...(church && { 'x-church': church }),
      })
      if (!result.ok) throw new Error(`${action}: ${await result.text()}`)
      return (await result.json()) as never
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
] as const satisfies [name: string, Status, address: string | null, away: number, often: number][]
type PersonName = (typeof people)[number][0]

/** A made-up church in a made-up town, with a season of attendance, visits planned and an outing running now. */
export async function fillChurch(world: World) {
  const { call: first } = await world.signIn('samuel@example.com')
  const { id: church } = await first('createChurch', { name: 'Fairview Chapel', pastor: 'Samuel Okafor' })
  const { call, token } = await world.signIn('samuel@example.com', church)
  await call('saveChurch', { address: '340 Oak St, Fairview, OH 45000', lon: -84.1874, lat: 39.7562 })

  const fields = await call('listFields')
  const field = (name: string) => idOf(fields, name)
  const staff = await addStaff(call)
  const ids = await addPeople(call, field('Phone'))
  await addAttendance(call, ids)
  const person = (name: PersonName) => ids[name]
  await call('addNote', { personId: person('Mabel Stroud'), body: 'Hip surgery in April. Needs rides until July.' })
  await call('assignVisit', { personId: person('Thomas Adeyemi'), userId: staff.visitation, startsAt: days(1) })
  await call('assignVisit', { personId: person('Simone Carter'), userId: staff.visitation })

  const outline = [
    { lon: -84.1903, lat: 39.7586 },
    { lon: -84.1855, lat: 39.7586 },
    { lon: -84.1855, lat: 39.7594 },
    { lon: -84.1903, lat: 39.7594 },
  ]
  const houses = await call('housesInside', { outline })
  const [form = never('survey')] = await call('listForms')
  const { id: outing } = await call('saveOuting', {
    name: 'Alder Street walk',
    startsAt: days(-0.02),
    endsAt: days(0.1),
    formId: form.id,
    volunteerIds: [staff.outreach, staff.pastor],
    houseIds: houses.map(({ id }) => id),
    defaults: { [field('Handed out')]: 'Welcome booklet' },
  })
  return { church, call, token, staff, person, houses, form, outing, field }
}

const never = (what: string) => {
  throw new Error(`The made-up church has no ${what}.`)
}
const idOf = (list: { id: string; name: string }[], name: string) =>
  (list.find((one) => one.name === name) ?? never(name)).id

async function addStaff(call: Call) {
  const add = async (name: string, role: Role) => {
    const [first = ''] = name.toLowerCase().split(' ')
    const { id } = await call('setStaff', { email: `${first}@example.com`, name, roles: [role] })
    return id
  }
  return {
    pastor: idOf(await call('listStaff'), 'Samuel Okafor'),
    admin: await add('Janet Pruitt', 'admin'),
    visitation: await add('Walt Hendricks', 'visitation'),
    attendance: await add('Tyler Nguyen', 'attendance'),
    outreach: await add('Marcy Boone', 'outreach'),
  }
}

async function addPeople(call: Call, phone: string) {
  const ids: Record<string, string> = {}
  for (const [index, [name, status, address]] of people.entries()) {
    const { id } = await call('savePerson', {
      name,
      status,
      answers: { [phone]: `555-01${10 + index}` },
      ...(address && { address: { address, city: 'Fairview', state: 'OH', zip: '45000' } }),
      ...(name === 'Nora Whitfield' && { addressHidden: true }),
    })
    ids[name] = id
  }
  return ids as Record<PersonName, string>
}

/** Eighteen Sundays. This week's is still empty, for the attendance test to fill in. */
async function addAttendance(call: Call, ids: Record<PersonName, string>) {
  for (let week = 17; week >= 0; week--) {
    const { id: gatheringId } = await call('saveGathering', {
      name: 'Sunday morning',
      startsAt: days(week === 0 ? -0.02 : -7 * week),
    })
    if (!week) return
    await Promise.all(
      people
        .filter(([, , , away, often]) => week > away && week <= away + often + 1)
        .map(([name]) => call('markAttendance', { gatheringId, personId: ids[name], present: true })),
    )
  }
}
