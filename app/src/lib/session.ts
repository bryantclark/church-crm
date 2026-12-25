import type { Role } from '@church-cards/server/actions'
import { useSyncExternalStore } from 'react'
import { Platform } from 'react-native'
import { secrets } from './storage'

type Session = {
  token: string | null
  email: string | null
  server: string
  church: string | null
  viewAs: Role | null
}

const defaultServer = process.env.EXPO_PUBLIC_SERVER ?? (Platform.OS === 'web' ? window.location.origin : '')
const saved = secrets.get('session')
let session: Session = {
  token: null,
  email: null,
  server: defaultServer,
  church: null,
  viewAs: null,
  ...(saved && JSON.parse(saved)),
}
const listeners = new Set<() => void>()

export const getSession = () => session

export function setSession(changes: Partial<Session>) {
  session = { ...session, ...changes }
  secrets.set('session', JSON.stringify({ ...session, viewAs: null }))
  listeners.forEach((listener) => listener())
}

export function onSession(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const useSession = () => useSyncExternalStore(onSession, getSession)
