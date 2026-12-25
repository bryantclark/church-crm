import { useState } from 'react'
import { useChange, type Output } from '../lib/api'
import { plural, toggle } from '../lib/format'
import { splitAddress, type Point } from '../lib/place'
import { Button, Link, Notice, Panel, Problem, Row, Stack, T, color, useWide } from '../ui'
import { Map } from '../ui/map/Map'

type House = Pick<Output<'housesInside'>[number], 'address' | 'doNotVisit' | 'id' | 'lat' | 'lon'>

/** The houses found so far, and which of them to visit. */
export function useHouses(existing: House[] = []) {
  const [found, setFound] = useState(existing)
  const [chosen, setChosen] = useState(() => new Set(existing.map(({ id }) => id)))
  return {
    found,
    chosen,
    add: (houses: House[]) => {
      setFound((all) => [...all, ...houses.filter(({ id }) => !all.some((house) => house.id === id))])
      setChosen((ids) => new Set([...ids, ...houses.filter(({ doNotVisit }) => !doNotVisit).map(({ id }) => id)]))
    },
    toggle: (id: string) => {
      if (!found.find((house) => house.id === id)?.doNotVisit) setChosen(new Set(toggle([...chosen], id)))
    },
    clear: () => {
      setFound([])
      setChosen(new Set())
    },
  }
}

const lookOf = (isChosen: boolean, doNotVisit: boolean) => {
  if (doNotVisit) return { fill: '#5b6c82', line: '#c6d5e6', fg: '#ffffff' }
  return isChosen
    ? { fill: color.blue, line: color.blue, fg: '#ffffff' }
    : { fill: '#f3f7fb', line: '#c6d5e6', fg: color.soft }
}

/** A map to draw around homes. Tapping a house leaves it out. */
export function DrawHouses({ houses, start }: { houses: ReturnType<typeof useHouses>; start?: Point }) {
  const wide = useWide()
  const { found, chosen } = houses
  const [outline, setOutline] = useState<Point[]>([])
  const drawing = outline.length > 0
  const find = useChange('housesInside', (inside) => {
    houses.add(inside)
    setOutline([])
  })
  const help = found.length
    ? 'Tap a house to leave it out, or tap the street to draw around more.'
    : 'Tap the map to draw a shape around the homes to visit.'

  return (
    <Panel style={{ flexGrow: 999, flexBasis: wide ? 480 : undefined }}>
      <Map
        inPage
        label="Tap around the homes to visit"
        style={{ height: wide ? 560 : 340 }}
        outline={outline}
        center={found.length ? undefined : start}
        zoom={16}
        dots={found.map(({ id, address, lon, lat, doNotVisit }) => ({
          id,
          lon,
          lat,
          text: splitAddress(address).number,
          size: 11,
          ...lookOf(chosen.has(id), doNotVisit),
        }))}
        onDot={drawing ? undefined : houses.toggle}
        onTap={(point) => setOutline([...outline, point])}
      />
      <Stack style={{ padding: 20 }}>
        <T as="h2">{plural(chosen.size, 'house')}</T>
        <T as="small">{drawing ? 'Keep tapping corners until the shape covers the homes.' : help}</T>
        {drawing && (
          <Row wrap gap={8}>
            <Button
              kind="main"
              title="Add these homes"
              disabled={outline.length < 3 || find.isPending}
              onPress={() => find.mutate({ outline })}
            />
            <Button title="Undo" onPress={() => setOutline(outline.slice(0, -1))} />
            <Button title="Clear" onPress={() => setOutline([])} />
          </Row>
        )}
        {find.data?.length === 0 && !drawing && (
          <Notice>No homes found there. The address list may not cover this area yet.</Notice>
        )}
        {chosen.size > 0 && !drawing && <Link title="Start over" onPress={houses.clear} />}
        <Problem error={find.error} />
      </Stack>
    </Panel>
  )
}
