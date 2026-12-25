export type Point = { lon: number; lat: number }

const rad = Math.PI / 180

/** Straight-line miles. */
export function miles(a: Point, b: Point) {
  const x = (b.lon - a.lon) * rad * Math.cos(((a.lat + b.lat) / 2) * rad)
  return Math.hypot(x, (b.lat - a.lat) * rad) * 3959
}

const length = (stops: Point[]) => stops.slice(1).reduce((sum, stop, i) => sum + miles(stops[i]!, stop), 0)

/** Streets are rarely straight lines, so distances shown to people are scaled up. */
export const roadMiles = (stops: Point[]) => length(stops) * 1.3

/** Nearest stop first, then untangled by reversing sections until nothing gets shorter. The first stop stays put. */
export function shortest<T extends Point>(stops: T[]): T[] {
  const left = [...stops]
  const route = left.splice(0, 1)
  while (left.length) {
    const last = route.at(-1)!
    const next = left.reduce((best, stop, i) => (miles(last, stop) < miles(last, left[best]!) ? i : best), 0)
    route.push(...left.splice(next, 1))
  }
  for (let improved = true; improved; ) {
    improved = false
    for (let i = 1; i < route.length - 1; i++)
      for (let j = i + 1; j < route.length; j++) {
        const swapped = [...route.slice(0, i), ...route.slice(i, j + 1).reverse(), ...route.slice(j + 1)]
        if (length(swapped) < length(route) - 1e-9) {
          route.splice(0, route.length, ...swapped)
          improved = true
        }
      }
  }
  return route
}
