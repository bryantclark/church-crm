import type { Status } from '@church-cards/server/actions'
import { ChevronRight } from 'lucide-react-native'
import { type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { Avatar, StatusTag, Sun } from './badges'
import { type TapProps, Tap } from './buttons'
import { Row, Grow, Panel } from './layout'
import { T } from './text'
import { color } from './theme'

export const Item = ({ first, next, children, style, ...props }: TapProps & { first?: boolean; next?: boolean }) => {
  const inside = (
    <>
      {children}
      {next && <ChevronRight size={20} color={color.faint} />}
    </>
  )
  const look = [styles.item, first && { borderTopWidth: 0 }, style]
  return props.onPress ? (
    <Tap {...props} style={look}>
      {inside}
    </Tap>
  ) : (
    <View style={look}>{inside}</View>
  )
}

/** A panel of rows with a line between each. */
export const List = <I,>({
  items,
  empty,
  render,
}: {
  items: readonly I[]
  empty?: string
  render: (item: I, first: boolean) => ReactNode
}) => (
  <Panel>
    {items.map((item, index) => render(item, index === 0))}
    {!items.length && empty && (
      <Item first>
        <T tone={color.soft}>{empty}</T>
      </Item>
    )}
  </Panel>
)

export const PersonItem = ({
  person,
  first,
  sub,
  away,
  end,
  style,
  ...props
}: TapProps & {
  person: { name: string | null; status?: Status }
  first?: boolean
  sub?: string
  away?: string
  end?: ReactNode
}) => (
  <Item first={first} style={style} {...props}>
    <Avatar name={person.name} />
    <Grow>
      <T as="name" numberOfLines={2}>
        {person.name ?? 'Unnamed'}
      </T>
      {sub && <T as="small">{sub}</T>}
      {away && (
        <Row gap={8} style={{ paddingLeft: 3 }}>
          <Sun />
          <T as="small" weight={500} tone={color.ink}>
            {away}
          </T>
        </Row>
      )}
    </Grow>
    {end ?? (person.status && <StatusTag status={person.status} />)}
  </Item>
)

const styles = StyleSheet.create({
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 64,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
})
