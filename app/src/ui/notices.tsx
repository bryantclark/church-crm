import { useIsFetching } from '@tanstack/react-query'
import { Check } from 'lucide-react-native'
import { useEffect, useState, type ReactNode } from 'react'
import { ActivityIndicator } from 'react-native'
import { Sun } from './badges'
import { Row, Grow } from './layout'
import { T } from './text'
import { color } from './theme'

/** A line marked with the yellow dot that means "look at this". */
export const Notice = ({ children }: { children: ReactNode }) => (
  <Row role="status">
    <Sun />
    <Grow>{typeof children === 'string' ? <T>{children}</T> : children}</Grow>
  </Row>
)

export const Done = ({ children }: { children: string }) => (
  <Row role="status" gap={8}>
    <Check size={20} color={color.blue} />
    <T weight={500} tone={color.deep}>
      {children}
    </T>
  </Row>
)

export const Problem = ({ error }: { error: Error | null }) =>
  error && (
    <Notice>
      {error.message === 'Failed to fetch' || error.message === 'Network request failed'
        ? 'No connection. Try again in a moment.'
        : error.message}
    </Notice>
  )

/** Shows that something is on its way. Only after a moment, so a quick page does not flicker. */
export const Loading = () => useIsFetching({ predicate: ({ state }) => state.status === 'pending' }) > 0 && <Spinner />

function Spinner() {
  const [isSlow, setIsSlow] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setIsSlow(true), 400)
    return () => clearTimeout(timer)
  }, [])
  return isSlow && <ActivityIndicator aria-label="Loading" size="large" color={color.blue} style={{ padding: 24 }} />
}
