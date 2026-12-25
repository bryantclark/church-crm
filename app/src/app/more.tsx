import { router } from 'expo-router'
import { pages, tabsFor, useMe } from '../lib/roles'
import { Grow, Item, List, NumberTile, Screen, T, color } from '../ui'

export default function More() {
  const { allowed } = useMe()
  return (
    <Screen title="More" width={640}>
      <List
        items={tabsFor(allowed).rest}
        render={(name, first) => {
          const { path, title, about, icon: Icon } = pages[name]
          return (
            <Item key={name} first={first} next onPress={() => router.push(path)} style={{ minHeight: 74 }}>
              <NumberTile>
                <Icon size={22} strokeWidth={1.8} color={color.blue} />
              </NumberTile>
              <Grow>
                <T as="name">{title}</T>
                <T as="small">{about}</T>
              </Grow>
            </Item>
          )
        }}
      />
    </Screen>
  )
}
