import { useEffect, useState } from 'react'

/** The time, kept current, so a page changes by itself when an outing starts or ends. */
export function useNow() {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15_000)
    return () => clearInterval(timer)
  }, [])
  return now
}
