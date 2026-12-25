import { router } from 'expo-router'
import { Platform } from 'react-native'
import { getSession } from './session'

const isSignedOut = Platform.OS === 'web' && !getSession().token && window.location.pathname !== '/sign-in'

/** The link someone opened while signed out. */
let arrival = isSignedOut ? window.location.pathname + window.location.search : null

/** Once they are in, opens it. Only the first time, so it never surprises the next person. */
export function openArrival() {
  if (arrival) router.replace(arrival)
  arrival = null
}
