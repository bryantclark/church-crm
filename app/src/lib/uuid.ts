/** A random version 4 id. Works on phones and on websites without https, where crypto.randomUUID is missing. */
export const uuid = () =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replaceAll(/[xy]/g, (letter) => {
    const n = Math.floor(Math.random() * 16)
    return (letter === 'x' ? n : (n & 3) | 8).toString(16)
  })
