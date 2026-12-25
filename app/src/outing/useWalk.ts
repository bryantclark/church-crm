import { useEffect, useState } from 'react'
import type { Point } from '../lib/place'
import { follow } from './location'
import { mark, outingState, stateOf, type House } from './store'
import { Tracker } from './track'

/** Follows the volunteer and marks each house they stop at, until paused or the page closes. */
export function useWalk(onVisit: () => void) {
  const [walk, setWalk] = useState<AbortController>()
  const [me, setMe] = useState<Point>()
  const [error, setError] = useState<string>()
  useEffect(() => () => walk?.abort(), [walk])

  const pause = () => setWalk(undefined)
  const start = () => {
    const controller = new AbortController()
    const tracker = new Tracker<House>()
    setWalk(controller)
    setError(undefined)
    follow((sample) => {
      const { outing, visits } = outingState()
      if (!outing) {
        pause()
        return
      }
      setMe(sample)
      const house = tracker.add(sample, outing.houses)
      if (house && stateOf(house, visits) === 'open') {
        mark(house)
        onVisit()
      }
    }, controller.signal).catch((reason: Error) => {
      pause()
      setError(reason.message)
    })
  }
  return { following: !!walk, me, error, start, pause }
}
