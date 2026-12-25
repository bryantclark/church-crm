import type { Feature, FeatureCollection, Geometry } from 'geojson'
import type { LayerSpecification } from 'maplibre-gl'
import type { StyleProp, ViewStyle } from 'react-native'
import type { Point } from '../../lib/place'
import { color } from '../theme'

type Dot = Point & {
  id: string
  fill: string
  fg?: string
  line?: string
  text?: string
  size?: number
  ring?: boolean
}

export type MapProps = {
  dots?: Dot[]
  /** Joined by a line, such as a route. */
  path?: Point[]
  /** Joined by separate lines, such as homes to a meeting place. */
  spokes?: [Point, Point][]
  outline?: Point[]
  me?: Point | null
  /** Where to look. Changing it moves the map. Without it, the map fits everything drawn. */
  center?: Point
  zoom?: number
  /** Space hidden behind floating panels. */
  padding?: { top?: number; right?: number; bottom?: number; left?: number }
  /** Space at the edges where the map's credits would be covered. */
  inset?: { right?: number; bottom?: number }
  /** For a map inside a scrolling page, so scrolling past it does not move it. */
  inPage?: boolean
  onDot?: (id: string) => void
  onTap?: (point: Point) => void
  style?: StyleProp<ViewStyle>
  label: string
}

export const mapStyle = process.env.EXPO_PUBLIC_MAP_STYLE ?? 'https://tiles.openfreemap.org/styles/positron'
/** For when the street map cannot be loaded. Houses still show, without their numbers. */
export const plainStyle = { version: 8 as const, sources: {}, layers: [] }
export const unitedStates = { center: { lon: -96, lat: 38.5 }, zoom: 3.2 }

const at = ({ lon, lat }: Point): [number, number] => [lon, lat]
const feature = (geometry: Geometry, properties = {}): Feature => ({ type: 'Feature', properties, geometry })
const point = (where: Point, properties?: object) => feature({ type: 'Point', coordinates: at(where) }, properties)
const line = (points: Point[]) => feature({ type: 'LineString', coordinates: points.map(at) })
const collect = (...features: Feature[]): FeatureCollection => ({ type: 'FeatureCollection', features })

function area(outline: Point[]) {
  const [first, second, third] = outline
  if (!first || !second) return []
  return third ? [feature({ type: 'Polygon', coordinates: [[...outline, first].map(at)] })] : [line(outline)]
}

/** Everything drawn on the map, as one data set per source. */
export function sources({ dots = [], path = [], spokes = [], outline = [], me }: MapProps) {
  const corners = outline.map((corner) => point(corner))
  return {
    outline: collect(...area(outline), ...corners),
    path: collect(...(path.length > 1 ? [line(path)] : []), ...spokes.map(line)),
    dots: collect(
      ...dots.map(
        ({ id, fill, fg = color.ink, line: edge = '#ffffff', text = '', size = 11, ring = false, ...where }) =>
          point(where, { id, fill, fg, line: edge, text, size, ring }),
      ),
    ),
    me: collect(...(me ? [point(me)] : [])),
  }
}

type SourceName = keyof ReturnType<typeof sources>
type Layer = LayerSpecification & { source: SourceName }

export const layers = [
  {
    id: 'outline-fill',
    type: 'fill',
    source: 'outline',
    filter: ['==', ['geometry-type'], 'Polygon'],
    paint: { 'fill-color': color.blue, 'fill-opacity': 0.14 },
  },
  { id: 'outline-line', type: 'line', source: 'outline', paint: { 'line-color': color.blue, 'line-width': 2.5 } },
  {
    id: 'outline-corner',
    type: 'circle',
    source: 'outline',
    filter: ['==', ['geometry-type'], 'Point'],
    paint: {
      'circle-radius': 6,
      'circle-color': '#ffffff',
      'circle-stroke-color': color.blue,
      'circle-stroke-width': 3,
    },
  },
  {
    id: 'path-edge',
    type: 'line',
    source: 'path',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': '#ffffff', 'line-width': 9 },
  },
  {
    id: 'path-line',
    type: 'line',
    source: 'path',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': color.mark, 'line-width': 4.5 },
  },
  {
    id: 'dot-ring',
    type: 'circle',
    source: 'dots',
    filter: ['get', 'ring'],
    paint: { 'circle-radius': ['+', ['get', 'size'], 7], 'circle-color': color.blue, 'circle-opacity': 0.25 },
  },
  {
    id: 'dot',
    type: 'circle',
    source: 'dots',
    paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 12, ['*', ['get', 'size'], 0.45], 17, ['get', 'size']],
      'circle-color': ['get', 'fill'],
      'circle-stroke-color': ['get', 'line'],
      'circle-stroke-width': 2,
    },
  },
  {
    id: 'dot-text',
    type: 'symbol',
    source: 'dots',
    minzoom: 15.5,
    filter: ['!=', ['get', 'text'], ''],
    layout: {
      'text-field': ['get', 'text'],
      'text-font': ['Noto Sans Bold'],
      'text-size': 11,
      'text-allow-overlap': true,
    },
    paint: { 'text-color': ['get', 'fg'] },
  },
  {
    id: 'me-halo',
    type: 'circle',
    source: 'me',
    paint: { 'circle-radius': 18, 'circle-color': color.mark, 'circle-opacity': 0.2 },
  },
  {
    id: 'me',
    type: 'circle',
    source: 'me',
    paint: {
      'circle-radius': 8,
      'circle-color': color.mark,
      'circle-stroke-color': '#ffffff',
      'circle-stroke-width': 3,
    },
  },
] satisfies Layer[]

/** West, south, east and north of everything drawn, or null for an empty map. */
export function bounds({ dots = [], path = [] }: MapProps): [number, number, number, number] | null {
  const points = [...dots, ...path]
  if (!points.length) return null
  const lons = points.map(({ lon }) => lon)
  const lats = points.map(({ lat }) => lat)
  return [
    Math.min(...lons) - 0.0005,
    Math.min(...lats) - 0.0005,
    Math.max(...lons) + 0.0005,
    Math.max(...lats) + 0.0005,
  ]
}

/** Changes whenever the map should move, and not when only a color does. */
export const viewOf = (props: MapProps) => JSON.stringify(props.center ? [props.center, props.zoom] : bounds(props))

export const paddingOf = ({ padding }: MapProps) => ({ top: 40, right: 40, bottom: 40, left: 40, ...padding })
