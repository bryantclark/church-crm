import { Check } from 'lucide-react-native'
import { type ReactNode } from 'react'
import { type StyleProp, type ViewStyle } from 'react-native'
import { Sun } from './badges'
import { Row, Grow } from './layout'
import { T } from './text'
import { color } from './theme'

/** A line marked with the yellow dot that means "look at this". */
export const Notice = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => (
  <Row role="status" style={style}>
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
