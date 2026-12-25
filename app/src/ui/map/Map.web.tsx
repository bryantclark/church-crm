import 'maplibre-gl/dist/maplibre-gl.css'
import { GeoJSONSource, Map as MapLibre, NavigationControl, setWorkerUrl } from 'maplibre-gl'
import { useEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import { bounds, layers, mapStyle, paddingOf, sources, unitedStates, type MapProps, type SourceName } from './layers'

setWorkerUrl('/map-worker.mjs')

export function Map(props: MapProps) {
  const element = useRef<HTMLDivElement>(null)
  const latest = useRef(props)
  latest.current = props
  const [map, setMap] = useState<MapLibre>()

  useEffect(() => {
    const { center, zoom = 17 } = latest.current.center ? latest.current : unitedStates
    const created = new MapLibre({
      container: element.current!,
      style: mapStyle,
      center,
      zoom,
      attributionControl: { compact: true },
      dragRotate: false,
      cooperativeGestures: latest.current.inPage,
    })
    if (matchMedia('(pointer: fine)').matches)
      created.addControl(new NavigationControl({ showCompass: false }), 'bottom-left')
    created.on('load', () => {
      for (const [name, data] of Object.entries(sources(latest.current)))
        created.addSource(name, { type: 'geojson', data })
      for (const layer of layers) created.addLayer(layer)
      setMap(created)
    })
    created.on('click', ({ point: { x, y }, lngLat }) => {
      const { onDot, onTap } = latest.current
      const [hit] =
        onDot && created.getLayer('dot')
          ? created.queryRenderedFeatures(
              [
                [x - 10, y - 10],
                [x + 10, y + 10],
              ],
              { layers: ['dot'] },
            )
          : []
      if (hit) onDot!(hit.properties.id)
      else onTap?.({ lon: lngLat.lng, lat: lngLat.lat })
    })
    const resizes = new ResizeObserver(() => created.resize())
    resizes.observe(element.current!)
    return () => {
      resizes.disconnect()
      created.remove()
    }
  }, [])

  const data = JSON.stringify(sources(props))
  useEffect(() => {
    if (!map) return
    for (const [name, value] of Object.entries(sources(latest.current)))
      map.getSource<GeoJSONSource>(name as SourceName)?.setData(value)
  }, [map, data])

  // Keeps the map's own buttons and credits clear of floating panels.
  const { right = 0, bottom = 0 } = props.inset ?? {}
  useEffect(() => {
    const controls = element.current!.querySelector<HTMLElement>('.maplibregl-control-container')!
    Object.assign(controls.style, { position: 'absolute', inset: `0 ${right}px ${bottom}px 0`, pointerEvents: 'none' })
  }, [right, bottom])

  const { center, zoom = 17 } = props
  const box = center ? null : bounds(props)?.join()
  useEffect(() => {
    if (!map) return
    const padding = paddingOf(latest.current)
    if (center) map.easeTo({ center, zoom, padding })
    else if (box) map.fitBounds(bounds(latest.current)!, { padding, maxZoom: 17, duration: 600 })
  }, [map, box, center?.lon, center?.lat, zoom])

  return (
    <View style={[{ backgroundColor: '#e6eff8' }, props.style]}>
      <div ref={element} role="region" aria-label={props.label} style={{ position: 'absolute', inset: 0 }} />
    </View>
  )
}
