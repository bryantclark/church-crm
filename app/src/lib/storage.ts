import * as SecureStore from 'expo-secure-store'
import Storage from 'expo-sqlite/kv-store'

/** Small secrets, such as the sign-in token. Encrypted by the phone. */
export const secrets = {
  get: (key: string) => SecureStore.getItem(key),
  set: (key: string, value: string | null) =>
    void (value === null ? SecureStore.deleteItemAsync(key) : SecureStore.setItem(key, value)),
}

/** Everything else kept on this phone. */
export const storage = {
  get: (key: string) => Storage.getItemSync(key),
  set: (key: string, value: string | null) =>
    value === null ? void Storage.removeItemSync(key) : Storage.setItemSync(key, value),
}
