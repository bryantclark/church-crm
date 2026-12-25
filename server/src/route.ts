import { z } from 'zod'

export const point = z.object({ lon: z.number(), lat: z.number() })
export type Point = z.infer<typeof point>

const rad = Math.PI / 180

/** Straight-line miles. */
export function miles(a: Point, b: Point) {
  const x = (b.lon - a.lon) * rad * Math.cos(((a.lat + b.lat) / 2) * rad)
  return Math.hypot(x, (b.lat - a.lat) * rad) * 3959
}

/** The length of a path through these stops, in the order given. */
const length = (stops: Point[]) => {
  let total = 0
  let last: Point | undefined
  for (const stop of stops) {
    if (last) total += miles(last, stop)
    last = stop
  }
  return total
}

/** Streets are rarely straight lines, so distances shown to people are scaled up. */
export const roadMiles = (stops: Point[]) => length(stops) * 1.3

/** Nearest stop first, then untangled by reversing sections until nothing gets shorter. The first stop stays put. */
export function shortest<T extends Point>(stops: T[]): T[] {
  let route = nearestFirst(stops)
  for (let shorter: T[] | null = route; shorter; shorter = untangle(route)) route = shorter
  return route
}

function nearestFirst<T extends Point>([start, ...rest]: T[]): T[] {
  if (!start) return []
  const [next] = rest.toSorted((a, b) => miles(start, a) - miles(start, b))
  return next ? [start, ...nearestFirst([next, ...rest.filter((stop) => stop !== next)])] : [start]
}

/** The route with one section reversed, if that makes it shorter. */
function untangle<T extends Point>(route: T[]): T[] | null {
  const longest = length(route) - 1e-9
  for (let from = 1; from < route.length - 1; from++) {
    for (let to = from + 2; to <= route.length; to++) {
      const swapped = [...route.slice(0, from), ...route.slice(from, to).toReversed(), ...route.slice(to)]
      if (length(swapped) < longest) return swapped
    }
  }
  return null
}
