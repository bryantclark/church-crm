import * as Location from 'expo-location'
import * as TaskManager from 'expo-task-manager'
import type { Sample } from './track'

const task = 'outing'
let listener: ((sample: Sample) => void) | null = null

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(task, async ({ data }) => {
  for (const { coords, timestamp } of data?.locations ?? [])
    listener?.({ lon: coords.longitude, lat: coords.latitude, accuracy: coords.accuracy ?? 100, at: timestamp })
})

/** Follows the phone's location, also with the screen off, until aborted. Fails when the user does not allow it. */
export async function follow(onSample: (sample: Sample) => void, signal: AbortSignal) {
  const { granted } = await Location.requestForegroundPermissionsAsync()
  if (!granted)
    throw new Error('Turn on location for Church Cards in your phone’s settings, or mark houses by tapping them.')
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
    if (listener === onSample) listener = null
    if (!listener) void Location.stopLocationUpdatesAsync(task)
  }
  if (signal.aborted) stop()
  else signal.addEventListener('abort', stop)
}

// Stop tracking left over from a time the app was closed mid-outing.
void Location.hasStartedLocationUpdatesAsync(task).then((started) => {
  if (started && !listener) void Location.stopLocationUpdatesAsync(task)
})
