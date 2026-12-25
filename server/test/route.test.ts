import { expect, test } from 'vitest'
import { roadMiles, shortest, type Point } from '../src/route.ts'

const permute = <T>(list: T[]): T[][] =>
  list.length < 2 ? [list] : list.flatMap((item, i) => permute(list.toSpliced(i, 1)).map((others) => [item, ...others]))

/** The same "random" numbers every time, so a failure can be repeated. */
function randomPoints(seed: number) {
  let last = seed
  const next = () => (last = (last * 16_807) % 2_147_483_647) / 2_147_483_647
  return (count: number): Point[] =>
    Array.from({ length: count }, () => ({ lon: -84 + next() / 10, lat: 39.7 + next() / 10 }))
}

test('the shortest route is close to the best of every order', () => {
  const points = randomPoints(7)
  let found = 0
  let best = 0
  for (let n = 0; n < 40; n++) {
    const stops = points(7)
    found += roadMiles(shortest(stops))
    best += Math.min(...permute(stops.slice(1)).map((order) => roadMiles([...stops.slice(0, 1), ...order])))
  }
  expect(found / best).toBeLessThan(1.05)
})

test('a route keeps its start and every stop, and is never longer', () => {
  const points = randomPoints(3)
  for (const count of [0, 1, 2, 3, 60]) {
    const stops = points(count)
    const route = shortest(stops)
    expect(route[0]).toBe(stops[0])
    expect(new Set(route)).toEqual(new Set(stops))
    expect(route).toHaveLength(count)
    expect(roadMiles(route)).toBeLessThanOrEqual(roadMiles(stops))
  }
})
