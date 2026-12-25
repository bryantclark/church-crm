import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { PeoplePicker } from '../cards/People'
import { useAction } from '../lib/api'
import { Bar, Grow, Panel, Problem, Row, Stack, T, color, status } from '../ui'
import { MapStage } from '../ui/MapStage'

export default function Meet() {
  const { people } = useLocalSearchParams<{ people?: string }>()
  const [chosen, setChosen] = useState(people ? people.split(',') : [])
  const { data: places = [], error } = useAction('findMeetingPlace', chosen.length > 1 ? { personIds: chosen } : null)
  const { data: pins = [] } = useAction('listPins')
  const homes = pins.filter(({ personId }) => chosen.includes(personId))
  const [best] = chosen.length > 1 ? places : []
  const farthest = Math.max(...places.map(({ averageMiles }) => averageMiles), 0.1)
  const hidden = chosen.length - new Set(homes.map(({ personId }) => personId)).size

  return (
    <MapStage
      title="Meeting place"
      back
      map={{
        label: 'Homes joined to the closest meeting place',
        spokes: best && homes.map((home) => [home, best]),
        dots: [
          ...homes.map(({ personId, lon, lat, status: kind }) => ({ id: personId, lon, lat, fill: status[kind].pin })),
          ...(best ? [{ id: 'best', lon: best.lon, lat: best.lat, fill: color.sun, line: color.ink, size: 15 }] : []),
        ],
      }}
    >
      <Panel pad>
        <T as="h2">{best ? `Closest to all ${homes.length}` : 'Choose at least two people'}</T>
        <Problem error={error} />
        {best &&
          places.map(({ label, personId, averageMiles, farthestMiles }) => (
            <Stack key={label} gap={6}>
              <Row>
                <Grow>
                  <T weight={600}>{personId ? `${label}'s home` : label}</T>
                </Grow>
                <T as="small">{averageMiles.toFixed(1)} mi average</T>
              </Row>
              <Bar share={averageMiles / farthest} tone={label === best.label ? color.sun : undefined} />
              <T as="small">Farthest person: {farthestMiles.toFixed(1)} miles</T>
            </Stack>
          ))}
        {hidden > 0 && <T as="small">{hidden} left out, because the address is hidden or missing.</T>}
      </Panel>
      <T as="h3">Who is coming</T>
      <PeoplePicker chosen={chosen} onChange={setChosen} />
    </MapStage>
  )
}
