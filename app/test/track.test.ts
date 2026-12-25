import { expect, test } from 'vitest'
import { Tracker, type Sample } from '../src/outing/track.ts'

type House = { id: string; lon: number; lat: number; x: number; y: number }
const at = (x: number, y: number) => ({
  lon: -84.19 + x / (111_320 * Math.cos((39.76 * Math.PI) / 180)),
  lat: 39.76 + y / 111_320,
})

function randomizer(seed: number) {
  let state = seed
  const next = () => {
    state = (state * 16_807) % 2_147_483_647
    return state / 2_147_483_647
  }
  return { next, normal: () => Math.sqrt(-2 * Math.log(next())) * Math.cos(2 * Math.PI * next()) }
}

/** Walks down one side of a street, going up to some doors and passing others. */
function walk({ seed, noise, spacing, count = 30 }: { seed: number; noise: number; spacing: number; count?: number }) {
  const { next, normal } = randomizer(seed)
  const houses: House[] = [22, -22].flatMap((y) =>
    Array.from({ length: count }, (_, i) => ({ id: `${y}:${i}`, x: i * spacing, y, ...at(i * spacing, y) })),
  )
  const tracker = new Tracker<House>()
  let clock = 0
  let x = -10
  let y = 7
  // GPS error drifts slowly instead of jumping around, so consecutive readings share most of it.
  let ex = normal() * noise
  let ey = normal() * noise
  const visited: string[] = []
  const marked: string[] = []
  const tick = () => {
    clock += 2000
    ex = ex * 0.95 + normal() * noise * 0.31
    ey = ey * 0.95 + normal() * noise * 0.31
    const sample: Sample = { ...at(x + ex, y + ey), accuracy: Math.max(4, noise * 1.5), at: clock }
    const house = tracker.add(sample, houses)
    if (house && !marked.includes(house.id)) marked.push(house.id)
  }
  const go = (toX: number, toY: number) => {
    while (Math.hypot(toX - x, toY - y) > 2.6) {
      const d = Math.hypot(toX - x, toY - y)
      x += ((toX - x) / d) * 2.6
      y += ((toY - y) / d) * 2.6
      tick()
    }
  }
  for (const house of houses.filter((h) => h.y > 0)) {
    go(house.x, 7)
    if (next() < 0.75) {
      go(house.x, 15)
      visited.push(house.id)
      for (let s = 0; s < 25 + next() * 90; s += 2) tick()
      go(house.x, 7)
    }
  }
  const right = marked.filter((id) => visited.includes(id)).length
  return { visited: visited.length, right, wrong: marked.length - right }
}

const total = (options: { noise: number; spacing: number }) => {
  const sum = { visited: 0, right: 0, wrong: 0 }
  for (let seed = 1; seed <= 40; seed++) {
    const run = walk({ seed: seed * 7919, ...options })
    for (const key of ['visited', 'right', 'wrong'] as const) sum[key] += run[key]
  }
  return { found: sum.right / sum.visited, wrong: sum.wrong / sum.visited }
}

test('good signal, houses 60 feet apart', () => {
  const { found, wrong } = total({ noise: 3, spacing: 18 })
  expect(found).toBeGreaterThan(0.98)
  expect(wrong).toBeLessThan(0.03)
})

test('ordinary signal, houses 60 feet apart', () => {
  const { found, wrong } = total({ noise: 5, spacing: 18 })
  expect(found).toBeGreaterThan(0.95)
  expect(wrong).toBeLessThan(0.05)
})

test('walking the whole street without stopping marks nothing', () => {
  const houses = Array.from({ length: 30 }, (_, i) => ({ id: String(i), ...at(i * 18, 15) }))
  const tracker = new Tracker()
  for (let i = 0; i < 200; i++) expect(tracker.add({ ...at(i * 2.6, 7), accuracy: 5, at: i * 2000 }, houses)).toBeNull()
})
