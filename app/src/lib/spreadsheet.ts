import Papa from 'papaparse'
import type { Input, Output } from './api'
import { toNumber } from './format.ts'

type Row = Input<'importPeople'>['rows'][number]
type FieldInfo = Pick<Output<'listFields'>[number], 'id' | 'name' | 'type' | 'options'>

export const builtIn = {
  name: 'Full name',
  first: 'First name',
  last: 'Last name',
  status: 'Status',
  address: 'Street address',
  unit: 'Unit',
  city: 'City',
  state: 'State',
  zip: 'ZIP code',
}
type BuiltIn = keyof typeof builtIn

const guesses: [BuiltIn, RegExp][] = [
  ['first', /first|given/],
  ['last', /last|surname|family name/],
  ['status', /status|membership/],
  ['zip', /zip|postal/],
  ['unit', /^(unit|apt|apartment|suite)/],
  ['city', /city|town/],
  ['state', /^(state|st)$/],
  ['address', /address|street/],
  ['name', /name|member|person/],
]

export function readSheet(text: string) {
  const { data } = Papa.parse<string[]>(text.replace(/^\uFEFF/, ''), { skipEmptyLines: 'greedy' })
  const [columns = [], ...rows] = data
  return { columns: columns.map((column) => column.trim()), rows }
}

/** Matches each column to part of a card, by its heading. */
export function guessTargets(columns: string[], fields: FieldInfo[]) {
  const used = new Set<string>()
  return columns.map((column) => {
    const heading = column.toLowerCase()
    const field =
      fields.find(({ name }) => name.toLowerCase() === heading) ??
      fields.find(
        ({ type }) =>
          (type === 'phone' && /phone|cell|mobile/.test(heading)) || (type === 'email' && /e-?mail/.test(heading)),
      ) ??
      fields.find(({ name }) => heading.includes(name.toLowerCase()))
    const target = field?.id ?? guesses.find(([, pattern]) => pattern.test(heading))?.[0] ?? null
    if (!target || used.has(target)) return null
    used.add(target)
    return target
  })
}

const states =
  'AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC'.split(
    ' ',
  )

/** Turns a cell into the kind of answer the field holds, or null when it does not fit. */
function toAnswer(text: string, { type, options }: FieldInfo) {
  if (type === 'number') return toNumber(text)
  if (type === 'checkbox') return /^(y|yes|true|1|x)$/i.test(text)
  if (type === 'date') return toDate(text)
  const option = (value: string) => options.find((one) => one.toLowerCase() === value.trim().toLowerCase())
  if (type === 'choice') return option(text) ?? null
  if (type === 'multi_choice') {
    const chosen = text
      .split(/[;,]/)
      .filter((part) => part.trim())
      .map(option)
    return chosen.includes(undefined) ? null : chosen
  }
  return text
}

function toDate(text: string) {
  const date = new Date(/^\d{4}-\d\d-\d\d$/.test(text) ? `${text}T12:00` : text)
  if (Number.isNaN(date.getTime())) return null
  // With a short year, 12/2/38 means 1938.
  if (!/\d{4}/.test(text) && date > new Date()) date.setFullYear(date.getFullYear() - 100)
  return date.toLocaleDateString('en-CA')
}

const statuses: [Row['status'], RegExp][] = [
  ['member', /^(active )?members?$/],
  ['regular', /^regulars?( attend(er|ee)s?)?$|^attend(er|ee)s?$/],
  ['visitor', /^(visitors?|guests?)$/],
]

/** Builds the cards to add, and says what had to be left out. */
export function toPeople(rows: string[][], targets: (string | null)[], fields: FieldInfo[]) {
  const problems = { noName: 0, badAddress: 0, badAnswer: 0, badStatus: 0 }
  const people: Row[] = []
  for (const cells of rows) {
    const cell = (target: string) => cells[targets.indexOf(target)]?.trim() ?? ''
    const name = cell('name') || [cell('first'), cell('last')].filter(Boolean).join(' ')
    if (!name) {
      problems.noName++
      continue
    }

    const given = cell('status').toLowerCase()
    const known = statuses.find(([, pattern]) => pattern.test(given))?.[0]
    if (given && !known) problems.badStatus++
    const status = known ?? (given ? 'visitor' : 'member')

    const address = {
      address: cell('address'),
      unit: cell('unit'),
      city: cell('city'),
      state: cell('state').toUpperCase(),
      zip: cell('zip').slice(0, 5).padStart(5, '0'),
    }
    const complete =
      !!address.address &&
      !!address.city &&
      states.includes(address.state) &&
      /^\d{5}$/.test(address.zip) &&
      !!cell('zip')
    if (address.address && !complete) problems.badAddress++

    const answers: Record<string, never> = {}
    for (const field of fields) {
      const text = cell(field.id)
      const answer = text ? toAnswer(text, field) : null
      if (text && answer === null) problems.badAnswer++
      if (answer !== null) answers[field.id] = answer as never
    }
    people.push({ name, status, answers, ...(complete && { address }) })
  }
  return { people, problems }
}

/** One row per person, for opening in Excel or Google Sheets. */
export function toSheet({
  person,
  house,
  residence,
  field,
  field_value: answers,
}: Pick<Output<'exportAll'>, 'person' | 'house' | 'residence' | 'field' | 'field_value'>) {
  const homes = new Map(house.map((row) => [row.id, row]))
  const homeOf = new Map(residence.map((row) => [row.personId, homes.get(row.houseId)]))
  const fields = field.filter((row) => row.appliesTo === 'person')
  const answerOf = new Map(answers.map((row) => [`${row.personId} ${row.fieldId}`, row.value]))
  return Papa.unparse(
    person.map((row) => {
      const home = homeOf.get(row.id)
      return {
        Name: row.name,
        Status: row.status,
        'Street address': home?.address,
        Unit: home?.unit,
        City: home?.city,
        State: home?.state,
        'ZIP code': home?.zip,
        ...Object.fromEntries(
          fields.map(({ id, name }) => {
            const value = answerOf.get(`${row.id} ${id}`)
            return [name, Array.isArray(value) ? value.join('; ') : value]
          }),
        ),
      }
    }),
    { escapeFormulae: true },
  )
}
