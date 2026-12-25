import type { Store } from './storage'

export const storage: Store = {
  get: (key) => localStorage.getItem(key),
  set: (key, value) => {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
  },
}

export const secrets = storage
