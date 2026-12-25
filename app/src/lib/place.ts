export type Point = { lon: number; lat: number }

/** Where something is, or undefined when nobody has placed it yet. */
export const pointOf = ({ lon, lat }: { lon: number | null; lat: number | null }): Point | undefined =>
  lon === null || lat === null ? undefined : { lon, lat }

/** "424 Birch St" as "424" and "Birch St". */
export function splitAddress(address: string) {
  const [, number = '', street = address] = /^(\d\S*)\s+(.+)$/.exec(address) ?? []
  return { number, street }
}
