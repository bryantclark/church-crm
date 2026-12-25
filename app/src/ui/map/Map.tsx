import { Camera, GeoJSONSource, Layer, Map as MapLibre, type CameraRef } from '@maplibre/maplibre-react-native'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { View } from 'react-native'
import { keysOf } from '../../lib/format'
import { bounds, layers, mapStyle, paddingOf, plainStyle, sources, unitedStates, viewOf, type MapProps } from './layers'

type Target = { center: [number, number]; zoom: number } | { bounds: NonNullable<ReturnType<typeof bounds>> }

function targetOf(props: MapProps): Target {
  const { center, zoom = 17 } = props
  const box = bounds(props)
  if (center) return { center: [center.lon, center.lat], zoom }
  return box ? { bounds: box } : { center: [unitedStates.center.lon, unitedStates.center.lat], zoom: unitedStates.zoom }
}

export function Map(props: MapProps) {
  const camera = useRef<CameraRef>(null)
  const [style, setStyle] = useState<string | typeof plainStyle>(mapStyle)
  const { onDot, onTap } = props
  const padding = paddingOf(props)
  const data = sources(props)
  const view = viewOf(props)

  const look = useEffectEvent(() => {
    const target = targetOf(props)
    if ('bounds' in target) camera.current?.fitBounds(target.bounds, { padding, duration: 600 })
    else if (props.center) camera.current?.easeTo({ ...target, padding, duration: 500 })
  })
  useEffect(() => look(), [view])

  return (
    <View aria-label={props.label} style={[{ backgroundColor: '#e6eff8' }, props.style]}>
      <MapLibre
        mapStyle={style}
        onDidFailLoadingMap={() => setStyle(plainStyle)}
        logo={false}
        style={{ flex: 1 }}
        onPress={({ nativeEvent }) => {
          const [lon, lat] = nativeEvent.lngLat
          onTap?.({ lon, lat })
        }}
      >
        <Camera ref={camera} initialViewState={{ ...targetOf(props), padding }} />
        {keysOf(data).map((name) => (
          <GeoJSONSource
            key={name}
            id={name}
            data={data[name]}
            hitbox={{ top: 12, right: 12, bottom: 12, left: 12 }}
            onPress={
              name === 'dots' && onDot
                ? (event) => {
                    event.stopPropagation()
                    const id: unknown = event.nativeEvent.features[0]?.properties?.['id']
                    if (typeof id === 'string') onDot(id)
                  }
                : undefined
            }
          >
            {layers
              .filter((layer) => layer.source === name)
              .map((layer) => (
                <Layer key={layer.id} {...layer} />
              ))}
          </GeoJSONSource>
        ))}
      </MapLibre>
    </View>
  )
}
