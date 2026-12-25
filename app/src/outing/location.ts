import * as Location from 'expo-location'
import * as TaskManager from 'expo-task-manager'
import type { Sample } from './track'

const task = 'outing'
type Listener = (sample: Sample) => void
let listener: Listener | null = null

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(task, ({ data }) => {
  // Expo's types leave out that nothing is passed when an update fails.
  const { locations = [] } = (data as Partial<typeof data> | undefined) ?? {}
  for (const { coords, timestamp } of locations) {
    listener?.({ lon: coords.longitude, lat: coords.latitude, accuracy: coords.accuracy ?? 100, at: timestamp })
  }
  return Promise.resolve()
})

/** Follows the phone's location, also with the screen off, until aborted. Fails when the user does not allow it. */
export async function follow(onSample: Listener, signal: AbortSignal) {
  const { granted, ios, android } = await Location.requestForegroundPermissionsAsync()
  if (!granted) {
    throw new Error('Turn on location for Church Cards in your phone’s settings, or mark houses by tapping them.')
  }
  if (ios?.accuracy === 'reduced' || android?.accuracy === 'coarse') {
    throw new Error(
      'Turn on precise location for Church Cards in your phone’s settings, or mark houses by tapping them.',
    )
  }
  if (signal.aborted) return
  listener = onSample
  await Location.startLocationUpdatesAsync(task, {
    accuracy: Location.Accuracy.BestForNavigation,
    timeInterval: 2000,
    activityType: Location.ActivityType.Fitness,
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: 'Outing in progress',
      notificationBody: 'Marking the houses you visit. Your path is never saved.',
      killServiceOnDestroy: true,
    },
  })
  const stop = () => {
    if (listener !== onSample) return
    listener = null
    void Location.stopLocationUpdatesAsync(task)
  }
  // oxlint-disable-next-line typescript/no-unnecessary-condition -- It can be aborted while starting.
  if (signal.aborted) stop()
  else signal.addEventListener('abort', stop)
}

/** Stops tracking left over from a time the app was closed mid-outing. */
async function stopLeftover() {
  const started = await Location.hasStartedLocationUpdatesAsync(task)
  if (started && !listener) await Location.stopLocationUpdatesAsync(task)
}
void stopLeftover()
