import type { Status, VisitResult } from '@church-cards/server/actions'

export const statusNames: Record<Status, string> = {
  member: 'Member',
  regular: 'Regular',
  visitor: 'Visitor',
  contact: 'Contact',
}
export const resultNames: Record<VisitResult, string> = {
  talked: 'Talked',
  no_answer: 'No answer',
  declined: 'Declined',
  do_not_return: 'Do not return',
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
export const nameOf = (name: string | null) => name ?? 'Unnamed'
export const initials = (name: string | null) =>
  name
    ?.split(' ')
    .map((word) => word[0])
    .slice(0, 2)
    .join('') ?? '?'
export const matches = (text: string, ...values: (string | null | undefined)[]) =>
  values.join(' ').toLowerCase().includes(text.trim().toLowerCase())
export const toggle = <T>(list: T[], item: T) =>
  list.includes(item) ? list.filter((other) => other !== item) : [...list, item]

/** "1,200" and "$1,200" as 1200, or null when it is not a number. */
export function toNumber(text: string) {
  const number = Number(text.replace(/[$,\s]/g, '') || NaN)
  return Number.isFinite(number) ? number : null
}

type When = string | Date
const formatter = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat('en-US', options)
  return (at: When) => format.format(new Date(at))
}
export const day = formatter({ month: 'long', day: 'numeric', year: 'numeric' })
export const shortDay = formatter({ weekday: 'short', month: 'short', day: 'numeric' })
export const time = formatter({ hour: 'numeric', minute: '2-digit' })
export const dayTime = formatter({
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})

/** "424 Birch St" as "424" and "Birch St". */
export function splitAddress(address: string) {
  const [, number = '', street = address] = /^(\d\S*)\s+(.+)$/.exec(address) ?? []
  return { number, street }
}
