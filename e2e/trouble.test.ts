import type { Page } from 'playwright'
import { afterAll, beforeAll, test } from 'vitest'
import { button, computer, makeBrowser, see, stand } from './browser.ts'
import { days, fillChurch, makeWorld, type World } from './world.ts'

/** What happens when the signal, the timing or someone else gets in the way. */
let world: World
let church: Awaited<ReturnType<typeof fillChurch>>
let browser: Awaited<ReturnType<typeof makeBrowser>>
const open = (...where: Parameters<typeof browser.open>) => browser.open(...where)

beforeAll(async () => {
  world = await makeWorld(3112)
  church = await fillChurch(world)
  browser = await makeBrowser(world, church)
}, 60_000)
afterAll(async () => {
  await browser.close()
  world.stop()
  if (browser.errors.length) throw new Error(browser.errors.join('\n'))
})

/** Opens the page but not the server's answers, as in an installed app without a signal. */
const loseSignal = (page: Page) => page.context().route(/\/api\//, (route) => route.abort())
const findSignal = (page: Page) => page.context().unroute(/\/api\//)

test.concurrent('an outing carries on when the app is opened again without a signal', async ({ expect }) => {
  const page = await open('marcy@example.com', `/outing/${church.outing}`)
  await see(page, /houses left/)
  await loseSignal(page)
  await page.reload()
  await see(page, /houses left/)
  await button(page, 'Start walking').click()
  const [house] = church.houses
  if (house) await stand(page, house)
  await see(page, /Marked visited at/)
  await findSignal(page)
  // The menu shows once the server answers, and the walk goes on.
  await page.getByLabel('Settings').waitFor({ timeout: 25_000 })
  await expect
    .poll(async () => (await church.call('getOuting', { id: church.outing })).visits.length, { timeout: 40_000 })
    .toBe(1)
  await button(page, 'Pause').waitFor()
}, 60_000)

test.concurrent('opening the app without a signal says so, then recovers', async () => {
  const page = await open('walt@example.com')
  await see(page, 'Thomas Adeyemi')
  await loseSignal(page)
  await page.reload()
  await see(page, "Can't reach the server")
  await findSignal(page)
  await page.getByText('Thomas Adeyemi').waitFor({ timeout: 25_000 })
}, 60_000)

test.concurrent('what was typed stays when it could not be saved', async ({ expect }) => {
  const { id } = await church.call('savePerson', { name: 'Ida Moss' })
  const page = await open('samuel@example.com', `/person/${id}`)
  await button(page, 'Edit card').click()
  await loseSignal(page)
  const name = page.getByLabel('Name, or leave blank')
  await name.fill('Ida Mossman')
  await name.blur()
  await see(page, 'No connection')
  expect(await name.inputValue()).toBe('Ida Mossman')
  await findSignal(page)
  await button(page, 'Done editing').click()
  await expect.poll(async () => (await church.call('getPerson', { id })).name).toBe('Ida Mossman')
})

test.concurrent('a survey stays open while the next house is marked', async ({ expect }) => {
  const { id } = await church.call('saveOuting', {
    name: 'Survey walk',
    startsAt: days(-0.02),
    endsAt: days(0.1),
    formId: church.form.id,
    volunteerIds: [church.staff.pastor],
    houseIds: church.houses.map((house) => house.id),
  })
  const page = await open('samuel@example.com', `/outing/${id}`)
  await button(page, 'Start walking').click()
  const [first, second] = church.houses
  if (!first || !second) throw new Error('The made-up street is too short.')
  await stand(page, first)
  await button(page, 'Take the survey').click()
  await stand(page, second, 90)
  await page.getByRole('dialog', { name: first.address }).waitFor()
  await button(page, 'Looking').click()
  await button(page, 'Save and keep walking').click()
  await button(page, 'Back to the last house').click()
  await expect.poll(() => button(page, 'Take the survey').count(), { timeout: 8000 }).toBe(1)
})

test.concurrent('attendance stays on one gathering until someone picks another', async ({ expect }) => {
  const page = await open('samuel@example.com', '/attendance')
  const picker = page.getByRole('button', { name: /^Gathering:/ })
  const before = await picker.getAttribute('aria-label')
  await church.call('saveGathering', { name: 'Evening study', startsAt: days(0.01) })
  await page.getByRole('checkbox', { name: 'Arlene Buckner' }).click()
  await page.waitForResponse(/listGatherings/)
  expect(await picker.getAttribute('aria-label')).toBe(before)

  await page.context().route(/listGatherings/, async (route) => {
    await new Promise((resolve) => {
      setTimeout(resolve, 1000)
    })
    await route.continue()
  })
  await button(page, 'New').click()
  await page.getByLabel('Name', { exact: true }).fill('Prayer lunch')
  await button(page, 'Take attendance').click()
  await page.getByRole('checkbox', { name: 'Harold Bright' }).click()
  expect(await picker.getAttribute('aria-label')).toContain('Prayer lunch')
  const lunch = (await church.call('listGatherings')).find(({ name }) => name === 'Prayer lunch')
  const here = async () =>
    (await church.call('getRoster', { gatheringId: lunch?.id ?? '' })).filter(({ present }) => present).length
  await expect.poll(here).toBe(1)
})

test.concurrent('changing an outing starts from what others just saved', async ({ expect }) => {
  const plan = {
    name: 'First name',
    startsAt: days(2),
    endsAt: days(2.1),
    formId: null,
    volunteerIds: [church.staff.outreach],
    houseIds: church.houses.slice(0, 2).map((house) => house.id),
  }
  const { id } = await church.call('saveOuting', plan)
  const page = await open('samuel@example.com', `/outing/${id}`, computer)
  await button(page, 'Change').click()
  const name = () => page.getByLabel('Name', { exact: true }).inputValue()
  await expect.poll(name, { timeout: 8000 }).toBe('First name')
  await page.goBack()
  await church.call('saveOuting', { ...plan, id, name: 'Second name' })
  await loseSignal(page)
  await button(page, 'Change').click()
  await see(page, 'No connection')
  expect(await page.getByLabel('Name', { exact: true }).count()).toBe(0)
  await findSignal(page)
  await expect.poll(name, { timeout: 25_000 }).toBe('Second name')
})

test.concurrent('attendance stays on screen when it cannot refresh', async ({ expect }) => {
  const page = await open('tyler@example.com')
  await page.clock.install()
  await page.goto(`${world.url}/attendance`)
  const tile = page.getByRole('checkbox', { name: 'Owen Fairley' })
  await tile.waitFor()
  await loseSignal(page)
  let failures = 0
  page.on('requestfailed', (request) => {
    if (request.url().endsWith('listGatherings')) failures++
  })
  await page.clock.fastForward(20_000)
  await page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')))
  await expect.poll(() => failures, { timeout: 15_000 }).toBeGreaterThan(3)
  expect(await tile.count()).toBe(1)
})

test.concurrent('old text in a field that became a date still shows', async () => {
  const field = { appliesTo: 'person' as const, name: 'Baptized', visibleTo: ['pastor' as const] }
  const { id: baptized } = await church.call('saveField', { ...field, type: 'text' })
  const { id } = await church.call('savePerson', { name: 'Ruth Vale', answers: { [baptized]: 'Easter 1998' } })
  await church.call('saveField', { ...field, id: baptized, type: 'date' })
  const page = await open('samuel@example.com', `/person/${id}`)
  await see(page, 'Easter 1998')
  await button(page, 'Edit card').click()
  await button(page, 'Pick a date').first().waitFor()
})

test.concurrent('homes can be tapped when the street map cannot load', async ({ expect }) => {
  const page = await open('samuel@example.com')
  await page.context().route(/openfreemap/, (route) => route.abort())
  await page.goto(`${world.url}/map`)
  const map = page.getByRole('region', { name: 'Map of homes' })
  await see(page, 'Tap a pin')
  const box = await map.boundingBox()
  const { width = 0, height = 0 } = box ?? {}
  // Tries a grid of spots, since where each home lands depends on the size of the screen.
  const spots = Array.from({ length: 400 }, (_, n) => [20 + (n % 20) * 18, 120 + Math.floor(n / 20) * 18] as const)
  for (const [x, y] of spots.filter(([left, top]) => left < width && top < height - 280)) {
    await page.mouse.click(x, y)
    if (await button(page, 'Open the house card').count()) break
  }
  expect(await button(page, 'Open the house card').count()).toBe(1)
})

test.concurrent('a link opened while signed out opens after signing in', async () => {
  const path = `/person/${church.person('Mabel Stroud')}`
  const page = await open(undefined, path)
  await page.getByLabel('Your email').fill('janet@example.com')
  await button(page, 'Email me a code').click()
  await page.getByLabel('Code').fill(await world.code('janet@example.com'))
  await button(page, 'Sign in').click()
  await page.waitForURL(world.url + path)
  await see(page, '555-0116')
})

test.concurrent('a card on a computer stays put while it is renamed', async ({ expect }) => {
  await church.call('savePerson', { name: 'Aaron First', status: 'member' })
  const page = await open('samuel@example.com', '/', computer)
  await see(page, 'Choose someone to see their card')
  await page.getByText('Aaron First').click()
  await button(page, 'Edit card').click()
  const name = page.getByLabel('Name, or leave blank')
  await name.fill('Zeb First')
  await name.blur()
  await page.getByRole('heading', { name: 'Zeb First' }).waitFor()
  expect(await name.inputValue()).toBe('Zeb First')
})
