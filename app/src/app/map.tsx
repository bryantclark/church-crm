import type { Status } from '@church-cards/server/actions'
import { router } from 'expo-router'
import { X } from 'lucide-react-native'
import { useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useAction } from '../lib/api'
import { keysOf, statusNames, toggle } from '../lib/format'
import { splitAddress } from '../lib/place'
import {
  Backdrop,
  Button,
  Glass,
  Grow,
  Header,
  IconButton,
  PersonItem,
  Loading,
  Pill,
  pressed,
  Problem,
  Row,
  T,
  status as looks,
  useDock,
  useWide,
} from '../ui'
import { Map as HomesMap } from '../ui/map/Map'

export default function MapPage() {
  const wide = useWide()
  const dock = useDock()
  const { top } = useSafeAreaInsets()
  const { data: pins = [], error, isPending } = useAction('listPins')
  const [off, setOff] = useState<Status[]>([])
  const [house, setHouse] = useState<string>()
  const shown = pins.filter(({ status }) => !off.includes(status))
  const people = pins.filter(({ houseId }) => houseId === house)
  const [first] = people
  const homes = [...new Map(shown.map((pin) => [pin.houseId, pin])).values()]

  return (
    <Backdrop>
      {wide && <Header title="Map" />}
      <View
        style={[{ flex: 1 }, wide && { marginHorizontal: 24, marginBottom: 24, borderRadius: 28, overflow: 'hidden' }]}
      >
        <HomesMap
          label="Map of homes"
          style={StyleSheet.absoluteFill}
          onDot={setHouse}
          onTap={() => setHouse(undefined)}
          padding={{ top: top + 90, bottom: wide ? 40 : dock + 120 }}
          inset={wide ? { right: 400 } : { bottom: dock + 95 }}
          dots={homes.map(({ houseId, lon, lat, address, status }) => ({
            id: houseId,
            lon,
            lat,
            fill: looks[status].pin,
            fg: status === 'member' ? '#ffffff' : undefined,
            line: status === 'contact' ? '#8fb0d8' : undefined,
            size: 13,
            text: splitAddress(address).number,
            ring: houseId === house,
          }))}
        />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ position: 'absolute', left: 0, right: 0, top: wide ? 0 : top + 8 }}
          contentContainerStyle={{ gap: 8, padding: 16, paddingBottom: 44 }}
        >
          {keysOf(statusNames).map((status) => (
            <Pill
              key={status}
              title={`${statusNames[status]}s`}
              dot={looks[status].pin}
              {...pressed(!off.includes(status))}
              faded={off.includes(status)}
              onPress={() => setOff(toggle(off, status))}
            />
          ))}
        </ScrollView>
        <Glass
          style={[
            { position: 'absolute', borderRadius: 26, padding: 18, gap: 8 },
            wide ? { right: 16, bottom: 16, width: 372 } : { left: 12, right: 12, bottom: dock },
          ]}
        >
          {first ? (
            <>
              <Row>
                <Grow>
                  <T as="h2">{first.address}</T>
                </Grow>
                <IconButton icon={X} label="Close" onPress={() => setHouse(undefined)} />
              </Row>
              {people.map((person) => (
                <PersonItem
                  key={person.personId}
                  first
                  person={person}
                  style={{ paddingHorizontal: 0 }}
                  onPress={() => router.push(`/person/${person.personId}`)}
                />
              ))}
              <Button kind="main" title="Open the house card" onPress={() => router.push(`/house/${first.houseId}`)} />
            </>
          ) : isPending || error ? (
            <>
              <Loading />
              <Problem error={error} />
            </>
          ) : (
            <>
              <T weight={600}>{pins.length ? 'Tap a pin to see who lives there' : 'No homes to show yet'}</T>
              <T as="small">
                {pins.length ? 'Hidden addresses are never shown here.' : 'Homes appear once a card has an address.'}
              </T>
            </>
          )}
        </Glass>
      </View>
    </Backdrop>
  )
}
