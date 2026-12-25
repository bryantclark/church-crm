export const storage = {
  get: (key: string) => localStorage.getItem(key),
  set: (key: string, value: string | null) =>
    value === null ? localStorage.removeItem(key) : localStorage.setItem(key, value),
}

export const secrets = storage
