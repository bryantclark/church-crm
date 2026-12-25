import { Camera, GeoJSONSource, Layer, Map as MapLibre, type CameraRef } from '@maplibre/maplibre-react-native'
import { useEffect, useRef } from 'react'
import { View } from 'react-native'
import { bounds, layers, mapStyle, paddingOf, sources, unitedStates, type MapProps, type SourceName } from './layers'

export function Map(props: MapProps) {
  const camera = useRef<CameraRef>(null)
  const { center, zoom = 17, onDot, onTap } = props
  const box = bounds(props)
  const start = center
    ? { center: [center.lon, center.lat] as [number, number], zoom }
    : box
      ? { bounds: box, padding: paddingOf(props) }
      : { center: [unitedStates.center.lon, unitedStates.center.lat] as [number, number], zoom: unitedStates.zoom }

  useEffect(() => {
    if (center)
      camera.current?.easeTo({ center: [center.lon, center.lat], zoom, padding: paddingOf(props), duration: 500 })
    else if (box) camera.current?.fitBounds(box, { padding: paddingOf(props), duration: 600 })
  }, [center?.lon, center?.lat, zoom, center ? null : box?.join()])

  return (
    <View aria-label={props.label} style={[{ backgroundColor: '#e6eff8' }, props.style]}>
      <MapLibre
        mapStyle={mapStyle}
        logo={false}
        style={{ flex: 1 }}
        onPress={({
          nativeEvent: {
            lngLat: [lon, lat],
          },
        }) => onTap?.({ lon, lat })}
      >
        <Camera ref={camera} initialViewState={start} />
        {Object.entries(sources(props)).map(([name, data]) => (
          <GeoJSONSource
            key={name}
            id={name}
            data={data}
            hitbox={{ top: 12, right: 12, bottom: 12, left: 12 }}
            onPress={
              name === 'dots' && onDot
                ? (event) => {
                    event.stopPropagation()
                    const id = event.nativeEvent.features[0]?.properties?.id
                    if (id) onDot(id)
                  }
                : undefined
            }
          >
            {layers
              .filter((layer) => layer.source === (name as SourceName))
              .map((layer) => (
                <Layer key={layer.id} {...layer} />
              ))}
          </GeoJSONSource>
        ))}
      </MapLibre>
    </View>
  )
}
