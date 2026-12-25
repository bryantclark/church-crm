import type { ReactNode } from 'react'
import { ScrollView, View } from 'react-native'
import { Glass } from './Glass'
import { panelStyle } from './layout'
import type { MapProps } from './map/layers'
import { Map } from './map/Map'
import { Backdrop, Header, Screen } from './Screen'
import { useWide } from './theme'

/** On a computer, a large map with a glass panel floating on it. On a phone, the map sits above the panel's content. */
export function MapStage({ title, map, children }: { title: string; map: MapProps; children: ReactNode }) {
  if (!useWide()) {
    return (
      <Screen title={title} back>
        <View style={panelStyle}>
          <Map {...map} inPage style={{ height: 300 }} />
        </View>
        {children}
      </Screen>
    )
  }
  return (
    <Backdrop>
      <Header title={title} />
      <View style={{ flex: 1, marginHorizontal: 24, marginBottom: 24, borderRadius: 28, overflow: 'hidden' }}>
        <Map {...map} padding={{ right: 420, ...map.padding }} inset={{ right: 410 }} style={{ flex: 1 }} />
        <Glass
          style={{
            position: 'absolute',
            top: 16,
            right: 16,
            width: 380,
            maxHeight: '95%',
            borderRadius: 24,
            overflow: 'hidden',
          }}
        >
          <ScrollView contentContainerStyle={{ padding: 14, gap: 14 }}>{children}</ScrollView>
        </Glass>
      </View>
    </Backdrop>
  )
}
