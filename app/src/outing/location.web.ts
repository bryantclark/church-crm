import type { Sample } from './track'

/** Follows the location until aborted, while the page is open. Fails when the user does not allow it. A website cannot do this with the screen off, so it keeps the screen on. */
export function follow(onSample: (sample: Sample) => void, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    let lock: WakeLockSentinel | undefined
    const stayAwake = () => {
      if (document.visibilityState === 'visible') {
        // Browsers without this simply let the screen turn off.
        // oxlint-disable-next-line typescript/no-unnecessary-condition -- Older browsers do not have it.
        navigator.wakeLock?.request('screen').then(
          (got) => {
            lock = got
          },
          () => {},
        )
      }
    }
    stayAwake()
    document.addEventListener('visibilitychange', stayAwake)
    const watch = navigator.geolocation.watchPosition(
      ({ coords, timestamp }) =>
        onSample({ lon: coords.longitude, lat: coords.latitude, accuracy: coords.accuracy, at: timestamp }),
      ({ code }) => {
        if (code === 1) reject(new Error('Allow location for this website, or mark houses by tapping them.'))
      },
      { enableHighAccuracy: true, maximumAge: 1000 },
    )
    signal.addEventListener('abort', () => {
      navigator.geolocation.clearWatch(watch)
      document.removeEventListener('visibilitychange', stayAwake)
      void lock?.release()
      resolve()
    })
  })
}
