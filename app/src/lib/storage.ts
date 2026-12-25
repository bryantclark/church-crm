import * as SecureStore from 'expo-secure-store'
import Storage from 'expo-sqlite/kv-store'

export type Store = {
  get: (key: string) => string | null
  /** Pass null to delete. */
  set: (key: string, value: string | null) => void
}

/** Small secrets, such as the sign-in token. Encrypted by the phone. */
export const secrets: Store = {
  get: (key) => SecureStore.getItem(key),
  set: (key, value) => {
    if (value === null) void SecureStore.deleteItemAsync(key)
    else SecureStore.setItem(key, value)
  },
}

/** Everything else kept on this phone. */
export const storage: Store = {
  get: (key) => Storage.getItemSync(key),
  set: (key, value) => {
    if (value === null) Storage.removeItemSync(key)
    else Storage.setItemSync(key, value)
  },
}
