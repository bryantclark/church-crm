import { readdir, readFile } from 'node:fs/promises'
import { chromium, type Browser, type Page } from 'playwright'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { days, fillChurch, makeWorld, type World } from './world.ts'

let world: World
let church: Awaited<ReturnType<typeof fillChurch>>
let browser: Browser
const errors: string[] = []

beforeAll(async () => {
  ;[world, browser] = await Promise.all([makeWorld(3111), chromium.launch()])
  church = await fillChurch(world)
}, 60_000)
afterAll(async () => {
  await browser?.close()
  world?.stop()
  expect(errors).toEqual([])
})

const phone = { width: 390, height: 844 }
const computer = { width: 1360, height: 900 }
const emptyMap = {
  version: 8,
  sources: {},
  layers: [],
  glyphs: 'https://tiles.openfreemap.org/{fontstack}/{range}.pbf',
}

/** Opens the app in its own browser window, signed in when given an email. */
async function open(email?: string, path = '/', viewport = phone) {
  const context = await browser.newContext({ viewport, timezoneId: 'America/New_York', acceptDownloads: true })
  context.setDefaultTimeout(8000)
  await context.route(/openfreemap/, (route) =>
    route.fulfill(route.request().url().endsWith('.pbf') ? { body: '' } : { json: emptyMap }),
  )
  // A stand-in for GPS. Tests call window.stand() to stay somewhere for a while.
  await context.addInitScript(() => {
    let onSample: PositionCallback
    let clock = Date.now()
    navigator.geolocation.watchPosition = (callback) => {
      onSample = callback
      return 1
    }
    Object.assign(window, {
      stand: (lon: number, lat: number, seconds: number) => {
        for (let second = 0; second < seconds; second++)
          onSample({
            coords: { longitude: lon, latitude: lat, accuracy: 5 },
            timestamp: (clock += 1000),
          } as GeolocationPosition)
      },
    })
  })
  if (email) {
    const { token } = await world.signIn(email)
    await context.addInitScript(
      (session) => localStorage.getItem('session') ?? localStorage.setItem('session', session),
      JSON.stringify({ token, email, server: world.url, church: church.church }),
    )
  }
  const page = await context.newPage()
  page.on('pageerror', (error) => {
    if (page.url().startsWith(world.url)) errors.push(`${page.url()} ${error.message}`)
  })
  await page.goto(world.url + path)
  return page
}
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true })
const see = (page: Page, text: string | RegExp) => page.getByText(text).first().waitFor()
const stand = (page: Page, { lon, lat }: { lon: number; lat: number }, seconds = 30) =>
  page.evaluate(
    ([x, y, time]) => (window as never as { stand: (...args: number[]) => void }).stand(x!, y!, time!),
    [lon, lat, seconds],
  )

test.concurrent('every page asks for a sign-in first', async () => {
  const files = await readdir('../app/src/app', { recursive: true })
  const paths = files
    .filter((file) => file.endsWith('.tsx') && !file.startsWith('_'))
    .map(
      (file) =>
        `/${file
          .slice(0, -4)
          .replace(/\[\w+\]/, church.outing)
          .replace(/index$/, '')}`,
    )
  const page = await open()
  for (const path of paths) {
    await page.goto(world.url + path)
    await page.getByLabel('Your email').waitFor()
  }
})

test.concurrent('someone new signs in, sets up a church and adds a card', async ({ expect }) => {
  const page = await open()
  await page.getByLabel('Your email').fill('new@example.com')
  await button(page, 'Email me a code').click()
  await page.getByLabel('Code').fill(await world.code('new@example.com'))
  await button(page, 'Sign in').click()
  await button(page, 'Set up a new church').click()
  await page.getByLabel('Church name').fill('Hillside')
  await page.getByLabel('Your name').fill('Pat Lane')
  await button(page, 'Create').click()
  await see(page, 'No cards yet')
  await button(page, 'New card').click()
  await page.getByLabel('Name, or leave blank').fill('Ada Ferris')
  await page.getByLabel('Phone').fill('555-0100')
  await page.getByLabel('Phone').blur()
  await button(page, 'Done editing').click()
  await see(page, '555-0100')
  await page.reload()
  await see(page, 'Ada Ferris')
  expect(await page.getByLabel('Phone').inputValue()).toBe('555-0100')
})

test.concurrent.for([
  ['samuel', 'Hip surgery', 'No connection'],
  ['janet', 'Ask someone to visit', 'Hip surgery'],
] as const)('%s opens a card', async ([name, shown, hidden], { expect }) => {
  const page = await open(`${name}@example.com`, `/person/${church.ids['Mabel Stroud']}`)
  await see(page, '555-0116')
  await see(page, shown)
  expect(await page.getByText(hidden).count()).toBe(0)
})

test.concurrent('a visitation worker sees only the people assigned to them', async ({ expect }) => {
  const page = await open('walt@example.com')
  await see(page, 'Thomas Adeyemi')
  await see(page, 'Simone Carter')
  expect(await page.getByText('Mabel Stroud').count()).toBe(0)
  await page.getByText('Thomas Adeyemi').click()
  await page.getByLabel('New note').fill('He would love a call from you.')
  await button(page, 'Save note').click()
  await expect
    .poll(async () => (await church.call('getPerson', { id: church.ids['Thomas Adeyemi'] })).notes.length)
    .toBe(1)
  expect(await page.getByText('He would love').count()).toBe(0)
  await page.goto(`${world.url}/person/${church.ids['Mabel Stroud']}`)
  await see(page, /not found|find/i)
})

test.concurrent('an attendance volunteer marks people, even without a signal', async ({ expect }) => {
  const page = await open('tyler@example.com')
  const tile = (name: string) => page.getByRole('checkbox', { name })
  await tile('Arlene Buckner').click()
  await page.context().setOffline(true)
  await tile('Harold Bright').click()
  await tile('Denise Pell').click()
  await see(page, 'No signal')
  await page.context().setOffline(false)
  const [gathering] = await church.call('listGatherings')
  const here = async () =>
    (await church.call('getRoster', { gatheringId: gathering.id }))
      .filter((one: any) => one.present)
      .map((one: any) => one.name)
      .sort()
  await expect.poll(here, { timeout: 8000 }).toEqual(['Arlene Buckner', 'Denise Pell', 'Harold Bright'])
  expect(await page.getByText('555-').count()).toBe(0)
})

test.concurrent('an outing marks itself, works without a signal, and leaves nothing behind', async ({ expect }) => {
  const page = await open('marcy@example.com')
  await page.getByText('Alder Street walk').click()
  await button(page, 'Start walking').click()
  const [first, second, third] = church.houses as [
    (typeof church.houses)[0],
    (typeof church.houses)[0],
    (typeof church.houses)[0],
  ]
  await stand(page, first)
  await see(page, /Marked visited at/)
  await button(page, 'Talked').click()

  await page.context().setOffline(true)
  await stand(page, second, 90)
  await see(page, 'No signal')
  await button(page, /^(No answer|Not home)$/).click()
  await button(page, /Take the survey/).click()
  await button(page, 'Looking').click()
  await button(page, 'Save and keep walking').click()
  await page.reload().catch(() => {}) // The website itself needs a signal to reload, but what was saved must survive.
  await page.context().setOffline(false)
  await page.goto(`${world.url}/outing/${church.outing}`)
  const visits = async () =>
    (await church.call('getOuting', { id: church.outing })).visits.map((visit: any) => visit.houseId).sort()
  await expect.poll(visits, { timeout: 8000 }).toEqual([first.id, second.id].sort())
  const answers = (await church.call('getOuting', { id: church.outing })).visits.flatMap((visit: any) =>
    Object.values(visit.answers),
  )
  expect(answers).toContain('Looking')
  expect(answers).toContain('Welcome booklet')

  await button(page, 'Finish').click()
  await see(page, '2 houses visited')
  await expect.poll(() => page.evaluate(() => JSON.stringify(localStorage))).not.toContain(third.address)
})

/** An outing of its own, so tests do not see each other's visits. */
async function makeOuting(name: string, startsAt: string, endsAt: string, volunteer = church.staff.outreach) {
  const [form] = await church.call('listForms')
  const { id } = await church.call('saveOuting', {
    name,
    startsAt,
    endsAt,
    formId: form.id,
    volunteerIds: [volunteer],
    houseIds: church.houses.map((house) => house.id),
  })
  return { id, visits: async () => (await church.call('getOuting', { id })).visits.map((visit: any) => visit.houseId) }
}

test.concurrent('a visit taken back and marked again without a signal still gets through', async ({ expect }) => {
  const outing = await makeOuting('Elm walk', days(-0.02), days(0.1))
  const page = await open('marcy@example.com', `/outing/${outing.id}`)
  const [first, second] = church.houses as [(typeof church.houses)[0], (typeof church.houses)[0]]
  await button(page, 'Start walking').click()
  await stand(page, first)
  await see(page, /Marked visited at/)
  await expect.poll(outing.visits).toEqual([first.id])

  await page.context().setOffline(true)
  await button(page, 'Wrong house?').click()
  await button(page, 'Remove it').click()
  await button(page, 'Mark visited').click()
  await see(page, /Marked visited at/)
  await stand(page, second, 90)
  await page.context().setOffline(false)
  await expect
    .poll(async () => (await outing.visits()).sort(), { timeout: 40_000 })
    .toEqual([first.id, second.id].sort())
}, 60_000)

test.concurrent('signing out mid-outing warns, then leaves nothing for the next person', async ({ expect }) => {
  // Someone of their own, since signing out ends their session everywhere.
  const { id: volunteer } = await church.call('setStaff', {
    email: 'dale@example.com',
    name: 'Dale Finch',
    roles: ['outreach'],
  })
  const outing = await makeOuting('Pine walk', days(-0.02), days(0.1), volunteer)
  const page = await open('dale@example.com', `/outing/${outing.id}`)
  await button(page, 'Start walking').click()
  await page.context().route(/uploadVisits/, (route) => route.abort())
  await stand(page, church.houses[0]!)
  await see(page, /Marked visited at/)
  await page.goto(world.url)
  await button(page, 'Account').click()
  await button(page, 'Sign out and lose 1 unsent visit').click()
  await page.getByLabel('Your email').waitFor()
  expect(await page.evaluate(() => localStorage.getItem('outing'))).toBeNull()
})

test.concurrent('a finished outing stays open to look back at', async ({ expect }) => {
  const outing = await makeOuting('Last week', days(-7), days(-6.9))
  const page = await open('samuel@example.com')
  await page.clock.install()
  await page.goto(`${world.url}/outing/${outing.id}`)
  await see(page, /houses left/)
  await page.clock.runFor(65_000)
  expect(await page.getByText(/houses left/).count()).toBeGreaterThan(0)
  expect(await page.evaluate(() => localStorage.getItem('outing'))).toBeNull()
})

test.concurrent('a blocked location is explained', async () => {
  const page = await open('marcy@example.com', `/outing/${church.outing}`)
  await page.evaluate(() => {
    navigator.geolocation.watchPosition = (_, onError) => {
      setTimeout(() => onError!({ code: 1, PERMISSION_DENIED: 1 } as GeolocationPositionError), 50)
      return 1
    }
  })
  await button(page, 'Start walking').click()
  await see(page, /Allow location/)
  await button(page, 'Start walking').waitFor()
})

test.concurrent('a typed birthday and an unclear number are handled', async ({ expect }) => {
  const born = church.field('Birthday')
  const { id } = await church.call('savePerson', {
    name: 'Opal Reyes',
    status: 'visitor',
    answers: { [born]: '1979-01-01' },
  })
  const page = await open('samuel@example.com', `/person/${id}`)
  await button(page, 'Edit card').click()
  await page.getByLabel('Birthday').pressSequentially('05061980')
  await page.getByLabel('Birthday').blur()
  const saved = async () => (await church.call('getPerson', { id })).answers.find((one: any) => one.id === born).value
  await expect.poll(saved).toBe('1980-05-06')
  await button(page, 'Status: Visitor').click()
  await page.getByText('Contact', { exact: true }).last().click()
  await button(page, 'They agreed').click()
  await expect.poll(async () => (await church.call('getPerson', { id })).status).toBe('contact')
  await button(page, 'Done editing').click()
  await see(page, 'May 6, 1980')
})

test.concurrent('the pastor sees the app as someone else', async ({ expect }) => {
  const page = await open('samuel@example.com', '/', computer)
  await see(page, 'Thomas Adeyemi')
  await button(page, 'Account').click()
  await page.getByRole('dialog').getByText('Outreach').click()
  await see(page, 'Viewing as Outreach')
  expect(await page.getByRole('link', { name: 'People' }).count()).toBe(0)
  await button(page, 'Stop').click()
  await page.getByRole('link', { name: 'People' }).click()
  await see(page, 'Mabel Stroud')
})

test.concurrent('a spreadsheet goes in and comes out', async ({ expect }) => {
  const page = await open('samuel@example.com', '/import', computer)
  const choosing = page.waitForEvent('filechooser')
  await button(page, 'Choose a file').click()
  await (
    await choosing
  ).setFiles({
    name: 'people.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Name,Cell,Address,City,State,Zip\nOpal Reyes,555-0177,318 Birch St,Fairview,OH,45000\n'),
  })
  await button(page, 'Add 1 person').click()
  await see(page, 'Added 1 person')
  await page.goto(`${world.url}/settings`)
  const downloading = page.waitForEvent('download')
  await button(page, 'Download people as a spreadsheet').click()
  const text = await readFile(await (await downloading).path(), 'utf8')
  expect(text).toContain('Opal Reyes,member,318 Birch St,,Fairview,OH,45000,555-0177')
  expect(text).toContain('Mabel Stroud,member')
})

test.concurrent('a link from an assistant opens the survey it wrote', async ({ expect }) => {
  const [form] = await church.call('listForms')
  const page = await open('samuel@example.com', `/fields?survey=${form.id}`)
  await see(page, 'Change survey')
  expect(await page.getByLabel('Survey name').inputValue()).toBe(form.name)
  await button(page, 'Save').click()
  await expect.poll(() => page.getByText('Change survey').count()).toBe(0)
})
