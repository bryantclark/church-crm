import { useSyncExternalStore } from 'react'
import type { Store } from './storage'

/**
 * State that outlives any one page, saved on this phone and picked up again next time.
 * `keep` chooses what to save. Returning null erases what was saved.
 */
export function observable<State extends object>(
  store: Store,
  key: string,
  empty: State,
  keep: (state: State) => Partial<State> | null,
) {
  const saved = store.get(key)
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only `set` below ever writes here.
  let state: State = { ...empty, ...(saved && (JSON.parse(saved) as Partial<State>)) }
  const listeners = new Set<() => void>()
  const get = () => state
  const subscribe = (listener: () => void) => {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }
  return {
    get,
    subscribe,
    set: (changes: Partial<State>) => {
      state = { ...state, ...changes }
      const kept = keep(state)
      store.set(key, kept && JSON.stringify(kept))
      for (const listener of listeners) listener()
    },
    use: () => useSyncExternalStore(subscribe, get),
  }
}
