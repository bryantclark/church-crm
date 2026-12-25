import 'maplibre-gl/dist/maplibre-gl.css'
import {
  AttributionControl,
  Map as MapLibre,
  NavigationControl,
  setWorkerUrl,
  type GeoJSONSource,
  type MapMouseEvent,
  type PointLike,
} from 'maplibre-gl'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { View } from 'react-native'
import { keysOf } from '../../lib/format'
import { bounds, layers, mapStyle, paddingOf, plainStyle, sources, unitedStates, viewOf, type MapProps } from './layers'

setWorkerUrl('/map-worker.mjs')

/** How far from a dot a tap still counts, in pixels. */
const slack = 10

export function Map(props: MapProps) {
  const { center, zoom = 17, inset: { right = 0, bottom = 0 } = {}, onDot, onTap } = props
  const element = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<MapLibre>()

  const tap = useEffectEvent(({ target, point: { x, y }, lngLat }: MapMouseEvent) => {
    const area: [PointLike, PointLike] = [
      [x - slack, y - slack],
      [x + slack, y + slack],
    ]
    const [hit] = onDot && target.getLayer('dot') ? target.queryRenderedFeatures(area, { layers: ['dot'] }) : []
    if (hit) onDot?.(String(hit.properties['id']))
    else onTap?.({ lon: lngLat.lng, lat: lngLat.lat })
  })

  const create = useEffectEvent((container: HTMLElement) => {
    const created = new MapLibre({
      container,
      style: mapStyle,
      ...(center ? { center, zoom } : unitedStates),
      attributionControl: false,
      dragRotate: false,
      cooperativeGestures: props.inPage,
    })
    // Both in one corner, so they stack and never cover each other.
    created.addControl(new AttributionControl({ compact: true }), 'bottom-left')
    if (matchMedia('(pointer: fine)').matches) {
      created.addControl(new NavigationControl({ showCompass: false }), 'bottom-left')
    }
    return created
  })

  useEffect(() => {
    const container = element.current
    if (!container) return undefined
    const created = create(container)
    let hasStyle = false
    created.on('style.load', () => {
      hasStyle = true
      setMap(created)
    })
    created.on('error', () => {
      if (!hasStyle) created.setStyle(plainStyle)
    })
    created.on('click', (event) => tap(event))
    const resizes = new ResizeObserver(() => created.resize())
    resizes.observe(container)
    return () => {
      resizes.disconnect()
      created.remove()
    }
  }, [])

  const drawing = sources(props)
  const draw = useEffectEvent((on: MapLibre) => {
    for (const name of keysOf(drawing)) {
      const source = on.getSource<GeoJSONSource>(name)
      if (source) void source.setData(drawing[name])
      else on.addSource(name, { type: 'geojson', data: drawing[name] })
    }
    for (const layer of layers) if (!on.getLayer(layer.id)) on.addLayer(layer)
  })
  const data = JSON.stringify(drawing)
  useEffect(() => {
    if (map) draw(map)
  }, [map, data])

  // Keeps the map's own buttons and credits clear of floating panels.
  useEffect(() => {
    const controls = element.current?.querySelector<HTMLElement>('.maplibregl-control-container')
    if (!controls) return
    Object.assign(controls.style, { position: 'absolute', inset: `0 ${right}px ${bottom}px 0`, pointerEvents: 'none' })
  }, [right, bottom])

  const look = useEffectEvent((on: MapLibre) => {
    const padding = paddingOf(props)
    const box = bounds(props)
    if (center) on.easeTo({ center, zoom, padding })
    else if (box) on.fitBounds(box, { padding, maxZoom: 17, duration: 600 })
  })
  const view = viewOf(props)
  useEffect(() => {
    if (map) look(map)
  }, [map, view])

  return (
    <View style={[{ backgroundColor: '#e6eff8' }, props.style]}>
      <div ref={element} role="region" aria-label={props.label} style={{ position: 'absolute', inset: 0 }} />
    </View>
  )
}
