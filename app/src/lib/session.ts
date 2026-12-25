import type { Role } from '@church-cards/server/actions'
import { Platform } from 'react-native'
import { observable } from './observable'
import { secrets } from './storage'

type Session = {
  token: string | null
  email: string | null
  server: string
  church: string | null
  viewAs: Role | null
}

const signedOut: Session = {
  token: null,
  email: null,
  server: process.env.EXPO_PUBLIC_SERVER ?? (Platform.OS === 'web' ? window.location.origin : ''),
  church: null,
  viewAs: null,
}

export const {
  get: getSession,
  set: setSession,
  subscribe: onSession,
  use: useSession,
} = observable(secrets, 'session', signedOut, (session) => ({ ...session, viewAs: null }))
