import { router } from 'expo-router'
import { useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { dayTime, plural, resultNames, time } from '../lib/format'
import { splitAddress } from '../lib/place'
import { useMe } from '../lib/roles'
import { useNow } from '../lib/useNow'
import { Backdrop, Glass, Grow, Item, Link, List, Notice, Pill, Row, Stack, T, color, useDock, useWide } from '../ui'
import { Map } from '../ui/map/Map'
import { HouseVisit, type Mode } from './HouseVisit'
import { discard, finish, stateOf, useOuting, useUnsent, type HouseState, type Outing } from './store'
import { nearest } from './track'
import { useWalk } from './useWalk'

const looks: Record<HouseState, { fill: string; fg: string; line: string }> = {
  barred: { fill: '#5b6c82', fg: '#ffffff', line: '#5b6c82' },
  visited: { fill: color.mark, fg: '#ffffff', line: color.mark },
  skip: { fill: '#ccdaea', fg: '#40546d', line: '#ccdaea' },
  open: { fill: '#ffffff', fg: color.ink, line: '#8fb0d8' },
}

/** The house in the panel, when it is not simply the last one marked. */
type Focus = { houseId?: string; mode?: Mode }

/** The map volunteers walk with, and a panel for the house they are at. */
export function LiveOuting({ outing, error }: { outing: Outing; error?: string }) {
  const wide = useWide()
  const dock = useDock()
  const now = useNow()
  const { top } = useSafeAreaInsets()
  const { visits } = useOuting()
  const [focus, setFocus] = useState<Focus>({})
  const [panelHeight, setPanelHeight] = useState(0)
  const pick = (houseId?: string) => setFocus({ houseId })
  // Walking up to the next house shows it, unless they are still answering at this one.
  const walk = useWalk(() => setFocus((before) => (before.mode ? before : {})))

  const { id, houses } = outing
  const running = Date.parse(outing.startsAt) <= now && Date.parse(outing.endsAt) > now
  const mine = visits.filter((visit) => visit.mine && !visit.removed)
  const find = (houseId?: string) => houses.find((house) => house.id === houseId)
  const latest = find(mine[0]?.houseId)
  const chosen = find(focus.houseId)
  const house = chosen ?? latest ?? (walk.me && nearest(houses, walk.me)[0]?.house)

  const panel = (
    <Stack gap={10}>
      <Warnings error={walk.error ?? error} />
      <Glass style={{ borderRadius: 30, padding: 20 }}>
        {house ? (
          <HouseVisit
            key={house.id}
            house={house}
            outing={outing}
            onMoved={pick}
            mode={focus.mode}
            onMode={(mode) => setFocus({ houseId: house.id, mode })}
            canMark={running}
          />
        ) : (
          <T>
            {running
              ? 'Tap Start walking. Houses mark themselves when you stop at the door. You can also tap a house.'
              : `Runs ${dayTime(outing.startsAt)} to ${time(outing.endsAt)}.`}
          </T>
        )}
        {chosen && latest && chosen !== latest && <Link title="Back to the last house" onPress={() => pick()} />}
      </Glass>
    </Stack>
  )

  return (
    <Backdrop>
      <Map
        label="Outing map. Visited houses are blue."
        style={StyleSheet.absoluteFill}
        onDot={pick}
        me={walk.me}
        center={walk.following && walk.me ? walk.me : chosen}
        zoom={18}
        padding={wide ? { right: 430 } : { top: top + 70, bottom: dock + 260 }}
        inset={wide ? { right: 410 } : { bottom: dock + panelHeight }}
        dots={houses.map((one) => ({
          id: one.id,
          lon: one.lon,
          lat: one.lat,
          ...looks[stateOf(one, visits)],
          size: 13,
          text: splitAddress(one.address).number,
          ring: one.id === house?.id,
        }))}
      />
      <Controls
        id={id}
        running={running}
        walk={walk}
        left={houses.filter((one) => stateOf(one, visits) === 'open').length}
      />
      {wide ? (
        <View style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 424 }}>
          <ScrollView contentContainerStyle={{ gap: 14, padding: 16 }}>
            {panel}
            {mine.length > 0 && (
              <List
                items={mine}
                render={(visit, first) => (
                  <Item key={visit.id} first={first} onPress={() => pick(visit.houseId)}>
                    <Grow>
                      <T weight={600}>{find(visit.houseId)?.address}</T>
                      <T as="small">{time(visit.visitedAt)}</T>
                    </Grow>
                    <T as="small">{visit.result ? resultNames[visit.result] : 'No result yet'}</T>
                  </Item>
                )}
              />
            )}
          </ScrollView>
        </View>
      ) : (
        <View
          onLayout={({ nativeEvent }) => setPanelHeight(nativeEvent.layout.height)}
          style={{ position: 'absolute', left: 12, right: 12, bottom: dock }}
        >
          {panel}
        </View>
      )}
    </Backdrop>
  )
}

type ControlsProps = { id: string; running: boolean; walk: ReturnType<typeof useWalk>; left: number }

function Controls({ id, running, walk: { following, start, pause }, left }: ControlsProps) {
  const { lead } = useMe()
  const wide = useWide()
  const { top } = useSafeAreaInsets()
  return (
    <Row gap={8} wrap style={{ position: 'absolute', left: 16, right: wide ? 424 : 16, top: top + (wide ? 16 : 10) }}>
      {running && (
        <Pill title={following ? 'Pause' : 'Start walking'} on={!following} onPress={following ? pause : start} />
      )}
      <Pill title={`${plural(left, 'house')} left`} disabled />
      {lead && <Pill title="Change" onPress={() => router.push(`/plan?id=${id}`)} />}
      {running && (
        <Pill
          title="Finish"
          onPress={() => {
            pause()
            void finish()
          }}
        />
      )}
    </Row>
  )
}

function Warnings({ error }: { error?: string }) {
  const { offline, problem } = useOuting()
  const unsent = useUnsent()
  const message = error ?? problem
  return (
    <>
      {message && (
        <Glass style={{ borderRadius: 20, padding: 14 }}>
          <Notice>{message}</Notice>
          {problem && <Link title={`Discard ${plural(unsent, 'unsent visit')}`} onPress={discard} />}
        </Glass>
      )}
      {offline && (
        <Glass style={{ borderRadius: 20, padding: 14 }}>
          <Notice>
            {unsent
              ? `No signal. ${plural(unsent, 'visit')} saved on this phone.`
              : 'No signal. Visits will be saved on this phone.'}
          </Notice>
        </Glass>
      )}
    </>
  )
}
