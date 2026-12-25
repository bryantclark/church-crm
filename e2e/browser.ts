import { chromium, type Page } from 'playwright'
import type { fillChurch, World } from './world.ts'

declare global {
  interface Window {
    /** Set by `open` below. */
    stand: (lon: number, lat: number, seconds: number) => void
  }
}

const phone = { width: 390, height: 844 }
export const computer = { width: 1360, height: 900 }
const emptyMap = {
  version: 8,
  sources: {},
  layers: [],
  glyphs: 'https://tiles.openfreemap.org/{fontstack}/{range}.pbf',
}

/** A real browser with the app in it. Map tiles are left out, since tests should not depend on another website. */
export async function makeBrowser(world: World, church: Awaited<ReturnType<typeof fillChurch>>) {
  const browser = await chromium.launch()
  const errors: string[] = []

  /** Opens the app in its own browser window, signed in when given an email. */
  async function open(email?: string, path = '/', viewport = phone) {
    const context = await browser.newContext({ viewport, timezoneId: 'America/New_York', acceptDownloads: true })
    context.setDefaultTimeout(8000)
    await context.route(/openfreemap/, (route) =>
      route.fulfill(route.request().url().endsWith('.pbf') ? { body: '' } : { json: emptyMap }),
    )
    // A stand-in for GPS. Tests call window.stand() to stay somewhere for a while.
    await context.addInitScript(() => {
      const watchers = new Set<PositionCallback>()
      let clock = Date.now()
      navigator.geolocation.watchPosition = (callback) => {
        watchers.add(callback)
        return watchers.size
      }
      navigator.geolocation.clearWatch = () => watchers.clear()
      Object.assign(window, {
        stand: (lon: number, lat: number, seconds: number) => {
          for (let second = 0; second < seconds; second++) {
            clock += 1000
            const sample = { coords: { longitude: lon, latitude: lat, accuracy: 5 }, timestamp: clock }
            for (const watcher of watchers) watcher(sample as GeolocationPosition)
          }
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
  return { open, errors, close: () => browser.close() }
}

export const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true })
export const see = (page: Page, text: string | RegExp) => page.getByText(text).first().waitFor()
/** Stays somewhere for a while, according to the made-up GPS. */
export const stand = (page: Page, { lon, lat }: { lon: number; lat: number }, seconds = 30) =>
  page.evaluate(([x, y, time]) => window.stand(x, y, time), [lon, lat, seconds] as const)
