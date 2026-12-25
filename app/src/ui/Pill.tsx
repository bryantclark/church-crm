import type { ComponentProps } from 'react'
import { Chip } from './buttons'
import { Glass } from './Glass'

/** A chip on glass, for floating over a map. */
export const Pill = ({ faded, ...props }: ComponentProps<typeof Chip> & { faded?: boolean }) => (
  <Glass style={{ borderRadius: 999, opacity: faded ? 0.6 : 1 }}>
    <Chip style={!props.on && { backgroundColor: 'transparent' }} {...props} />
  </Glass>
)
