import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Linking } from 'react-native'
import { PeoplePicker } from '../cards/People'
import { useAction, useChange, type Output } from '../lib/api'
import { nameOf, plural } from '../lib/format'
import { pointOf, type Point } from '../lib/place'
import { Grow, Item, Link, List, Notice, Panel, Problem, Screen, Stack, T, color } from '../ui'
import { MapStage } from '../ui/MapStage'

const directions = ({ lon, lat }: Point) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`

export default function RoutePage() {
  const { people } = useLocalSearchParams<{ people?: string }>()
  const { data: visits, error } = useAction('listVisits')
  const { data: church, error: churchError } = useAction('getChurch')
  if (!visits || !church) {
    return (
      <Screen title="Visit route" back>
        <Problem error={error ?? churchError} />
      </Screen>
    )
  }
  return (
    <Plan
      key={people}
      start={pointOf(church)}
      visits={visits}
      first={people ? people.split(',') : [...new Set(visits.map(({ personId }) => personId))]}
    />
  )
}

function Plan({ first, start, visits }: { first: string[]; start?: Point; visits: Output<'listVisits'> }) {
  const [chosen, setChosen] = useState(first)
  const { data: route, error } = useAction('planRoute', chosen.length ? { personIds: chosen, start } : null)
  const complete = useChange('completeVisit')
  const stops = chosen.length ? (route?.stops ?? []) : []
  return (
    <MapStage
      title="Visit route"
      map={{
        label: 'Route to each stop',
        path: [...(start ? [start] : []), ...stops],
        dots: [
          ...(start ? [{ ...start, id: 'church', fill: color.ink, size: 9 }] : []),
          ...stops.map(({ id, lon, lat }, index) => ({
            id,
            lon,
            lat,
            fill: color.blue,
            fg: '#ffffff',
            size: 14,
            text: String(index + 1),
          })),
        ],
      }}
    >
      {stops.length > 0 && route && (
        <Panel pad style={{ gap: 4 }}>
          <T as="h2">
            {plural(stops.length, 'stop')}, {route.miles.toFixed(1)} miles
          </T>
          <T as="small">
            {route.milesSaved >= 0.1 ? `${route.milesSaved.toFixed(1)} miles shorter than the order you picked. ` : ''}
            Distances are estimates.
          </T>
        </Panel>
      )}
      <Problem error={error ?? complete.error} />
      <List
        items={stops}
        empty="Add someone below to plan a route."
        render={(stop, isFirst) => {
          const asked = visits.filter(({ personId }) => personId === stop.id)
          const visit = asked.find(({ mine }) => mine) ?? asked[0]
          return (
            <Item key={stop.id} first={isFirst} style={{ flexWrap: 'wrap' }}>
              <T weight={700} tone={color.blue}>
                {stops.indexOf(stop) + 1}
              </T>
              <Grow style={{ flexBasis: 150 }}>
                <Link
                  title={nameOf(stop.name)}
                  tone={color.ink}
                  onPress={() => router.push(`/person/${stop.id}`)}
                  style={{ minHeight: 28 }}
                />
                <T as="small">{stop.address}</T>
              </Grow>
              <Stack gap={0} style={{ alignItems: 'flex-end' }}>
                <Link
                  title="Directions"
                  onPress={() => void Linking.openURL(directions(stop))}
                  style={{ minHeight: 36 }}
                />
                {visit ? (
                  <Link
                    title="Visited"
                    onPress={() => {
                      complete.mutate({ id: visit.id })
                      setChosen(chosen.filter((id) => id !== stop.id))
                    }}
                    style={{ minHeight: 36 }}
                  />
                ) : (
                  <Link
                    title="Leave out"
                    tone={color.soft}
                    onPress={() => setChosen(chosen.filter((id) => id !== stop.id))}
                    style={{ minHeight: 36 }}
                  />
                )}
              </Stack>
            </Item>
          )
        }}
      />
      {chosen.length > 0 && !!route?.missing.length && (
        <Notice>{`Not on the route, because the address is hidden or missing: ${route.missing.map(({ name }) => nameOf(name)).join(', ')}.`}</Notice>
      )}
      <PeoplePicker label="Add a stop" chosen={chosen} onChange={setChosen} />
    </MapStage>
  )
}
