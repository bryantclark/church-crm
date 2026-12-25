import { readdir, readFile } from 'node:fs/promises'
import { afterAll, beforeAll, test } from 'vitest'
import { button, computer, makeBrowser, see, stand } from './browser.ts'
import { days, fillChurch, makeWorld, type World } from './world.ts'

let world: World
let church: Awaited<ReturnType<typeof fillChurch>>
let browser: Awaited<ReturnType<typeof makeBrowser>>
const open = (...where: Parameters<typeof browser.open>) => browser.open(...where)

beforeAll(async () => {
  world = await makeWorld(3111)
  church = await fillChurch(world)
  browser = await makeBrowser(world, church)
}, 60_000)
afterAll(async () => {
  await browser.close()
  world.stop()
  if (browser.errors.length) throw new Error(browser.errors.join('\n'))
})

const houseAt = (index: number) => {
  const house = church.houses[index]
  if (!house) throw new Error('The made-up street is too short.')
  return house
}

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
    await see(page, 'Your email')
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
  const page = await open(`${name}@example.com`, `/person/${church.person('Mabel Stroud')}`)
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
    .poll(async () => (await church.call('getPerson', { id: church.person('Thomas Adeyemi') })).notes.length)
    .toBe(1)
  await expect.poll(() => page.getByText('He would love').count()).toBe(0)
  await page.goto(`${world.url}/person/${church.person('Mabel Stroud')}`)
  await see(page, 'Not found, or your role cannot do this.')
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
  const here = async () => {
    const roster = await church.call('getRoster', { gatheringId: gathering?.id ?? '' })
    return roster
      .filter(({ present }) => present)
      .map(({ name }) => String(name))
      .toSorted()
  }
  await expect.poll(here, { timeout: 8000 }).toEqual(['Arlene Buckner', 'Denise Pell', 'Harold Bright'])
  expect(await page.getByText('555-').count()).toBe(0)
})

test.concurrent('an outing marks itself, works without a signal, and leaves nothing behind', async ({ expect }) => {
  const page = await open('marcy@example.com')
  await page.getByText('Alder Street walk').click()
  await button(page, 'Start walking').click()
  const [first, second, third] = [houseAt(0), houseAt(1), houseAt(2)]
  await stand(page, first)
  await see(page, /Marked visited at/)
  await button(page, 'Talked').click()

  await page.context().setOffline(true)
  await stand(page, second, 90)
  await see(page, 'No signal')
  await button(page, 'No answer').click()
  await button(page, /Take the survey/).click()
  await button(page, 'Looking').click()
  await button(page, 'Save and keep walking').click()
  await page.reload().catch(() => {}) // The website itself needs a signal to reload, but what was saved must survive.
  await page.context().setOffline(false)
  await page.goto(`${world.url}/outing/${church.outing}`)
  const visits = async () =>
    (await church.call('getOuting', { id: church.outing })).visits.map((visit) => visit.houseId).toSorted()
  await expect.poll(visits, { timeout: 8000 }).toEqual([first.id, second.id].toSorted())
  const answers = (await church.call('getOuting', { id: church.outing })).visits.flatMap((visit) =>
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
  const { id } = await church.call('saveOuting', {
    name,
    startsAt,
    endsAt,
    formId: church.form.id,
    volunteerIds: [volunteer],
    houseIds: church.houses.map((house) => house.id),
  })
  return { id, visits: async () => (await church.call('getOuting', { id })).visits.map((visit) => visit.houseId) }
}

test.concurrent('a visit taken back and marked again without a signal still gets through', async ({ expect }) => {
  const outing = await makeOuting('Elm walk', days(-0.02), days(0.1))
  const page = await open('marcy@example.com', `/outing/${outing.id}`)
  const [first, second] = [houseAt(0), houseAt(1)]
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
    .poll(async () => (await outing.visits()).toSorted(), { timeout: 40_000 })
    .toEqual([first.id, second.id].toSorted())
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
  await stand(page, houseAt(0))
  await see(page, /Marked visited at/)
  await page.goto(world.url)
  await button(page, /^Account/).click()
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
      setTimeout(() => onError?.({ code: 1, PERMISSION_DENIED: 1 } as GeolocationPositionError), 50)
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
  const saved = async () => (await church.call('getPerson', { id })).answers.find((one) => one.id === born)?.value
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
  await button(page, /^Account/).click()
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
  const { form } = church
  const page = await open('samuel@example.com', `/fields?survey=${form.id}`)
  await see(page, 'Change survey')
  expect(await page.getByLabel('Survey name').inputValue()).toBe(form.name)
  await button(page, 'Save').click()
  await expect.poll(() => page.getByText('Change survey').count()).toBe(0)
})
