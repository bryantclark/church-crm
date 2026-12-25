import type { Point } from '../lib/place'

export type Sample = Point & { accuracy: number; at: number }

/** Seconds of standing near one house that count as a visit. */
const stay = 20
/** Farthest a volunteer can be from a house's map point, in meters. */
const reach = 32
/** Moving more than this many meters during the stay means walking past. */
const drift = 8
/** Meters between one stop and the next. Less than this is the same stop with a wandering signal. */
const apart = 10

const meters = (a: Point, b: Point) => {
  const north = (b.lat - a.lat) * 111_320
  const east = (b.lon - a.lon) * 111_320 * Math.cos((a.lat * Math.PI) / 180)
  return Math.hypot(north, east)
}

/** The average position, trusting accurate readings more. */
const average = (samples: Sample[]): Point => {
  const weigh = (value: (sample: Sample) => number) =>
    samples.reduce((sum, sample) => sum + value(sample) / sample.accuracy ** 2, 0)
  const total = weigh(() => 1)
  return { lon: weigh(({ lon }) => lon) / total, lat: weigh(({ lat }) => lat) / total }
}

export const nearest = <H extends Point>(houses: H[], to: Point) =>
  houses.map((house) => ({ house, away: meters(house, to) })).toSorted((a, b) => a.away - b.away)

/**
 * Watches a walk and names each house where the volunteer stops. The walk itself is never kept.
 * Always pass every house, visited or not. Otherwise a long talk at one door would mark the house next to it.
 */
export class Tracker<H extends Point & { id: string }> {
  #recent: Sample[] = []
  #stop: Point | null = null

  /** Returns the house just visited, once per stop. */
  add(sample: Sample, houses: H[]): H | null {
    if (sample.accuracy > 35) return null
    this.#recent = [...this.#recent.filter(({ at }) => sample.at - at <= stay * 1000), sample]
    const [first = sample] = this.#recent
    if (sample.at - first.at < stay * 850 || this.#recent.length < 4) return null

    const half = this.#recent.length >> 1
    const here = average(this.#recent)
    const walking = meters(average(this.#recent.slice(0, half)), average(this.#recent.slice(half))) > drift
    if (walking || (this.#stop && meters(this.#stop, here) < apart)) return null
    const [closest] = nearest(houses, here)
    if (!closest || closest.away > reach) return null
    this.#stop = here
    return closest.house
  }
}
