import type { AnswerValue } from '@church-cards/server/actions'
import Papa from 'papaparse'
import type { Input, Output } from './api'
import { isoDay, toNumber } from './format.ts'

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
  ['first', /^(first|given) ?(name)?$/],
  ['last', /^(last|family) ?(name)?$|^surname$/],
  ['status', /status|^membership( type)?$/],
  ['zip', /zip|postal/],
  ['unit', /^(unit|apt|apartment|suite)/],
  ['city', /city|town/],
  ['state', /^(state|st)$/],
  ['address', /address|street/],
  ['name', /^((full|member|person|display)('?s)? ?)?name$|^(member|person)$/],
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
    const heading = column.toLowerCase().replaceAll('_', ' ')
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

const states = new Set(
  'AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC'.split(
    ' ',
  ),
)

/** Turns a cell into the kind of answer the field holds, or null when it does not fit. */
function toAnswer(text: string, { type, options }: FieldInfo): AnswerValue {
  if (type === 'number') return toNumber(text)
  if (type === 'checkbox') return /^(y|yes|true|1|x)$/i.test(text)
  if (type === 'date') return toDate(text)
  const option = (value: string) => options.find((one) => one.toLowerCase() === value.trim().toLowerCase())
  if (type === 'choice') return option(text) ?? null
  if (type === 'multi_choice') {
    const parts = text.split(/[;,]/).filter((part) => part.trim())
    const chosen = parts.map(option).filter((one) => one !== undefined)
    return chosen.length === parts.length ? chosen : null
  }
  return text
}

function toDate(text: string) {
  // "5/20" and "May 20" have no year, and would come in as 2001.
  if ((text.match(/\d+|[a-z]{3,}/gi) ?? []).length < 3) return null
  const date = new Date(/^\d{4}-\d\d-\d\d$/.test(text) ? `${text}T12:00` : text)
  if (Number.isNaN(date.getTime())) return null
  // With a short year, 12/2/38 means 1938.
  if (!/\d{4}/.test(text) && date > new Date()) date.setFullYear(date.getFullYear() - 100)
  return isoDay(date)
}

const statuses: [Row['status'], RegExp][] = [
  ['member', /^(active )?members?$/],
  ['regular', /^regulars?( attend(er|ee)s?)?$|^attend(er|ee)s?$/],
  ['visitor', /^(visitors?|guests?)$/],
]

/** The address in a row, and whether enough of it is there to use. */
function addressOf(cell: (target: BuiltIn) => string) {
  // Spreadsheets drop the zero at the start of a ZIP code.
  const zip = cell('zip').slice(0, 5).padStart(5, '0')
  const address = {
    address: cell('address'),
    unit: cell('unit'),
    city: cell('city'),
    state: cell('state').toUpperCase(),
    zip,
  }
  const isComplete =
    !!address.address && !!address.city && states.has(address.state) && /^\d{5}$/.test(zip) && !!cell('zip')
  return { address, isComplete }
}

/** Anything not recognized comes in as a visitor. A list without statuses is taken to be the members. */
function statusOf(text: string): Pick<Row, 'status'> & { isKnown: boolean } {
  if (!text) return { status: 'member', isKnown: true }
  const status = statuses.find(([, pattern]) => pattern.test(text.toLowerCase()))?.[0]
  return { status: status ?? 'visitor', isKnown: !!status }
}

/** Joins the parts of a name. A full name is only used when there is no first name beside the last one. */
function nameOf(cell: (target: string) => string) {
  const [first, last, name] = [cell('first'), cell('last'), cell('name')]
  if (!name || (first && last)) return [first, last].filter(Boolean).join(' ')
  return name.includes(last) ? name : `${name} ${last}`
}

/** Builds the cards to add, and says what had to be left out. */
export function toPeople(rows: string[][], targets: (string | null)[], fields: FieldInfo[]) {
  const problems = { noName: 0, badAddress: 0, badAnswer: 0, badStatus: 0 }
  const people: Row[] = []
  for (const cells of rows) {
    const cell = (target: string) => cells[targets.indexOf(target)]?.trim() ?? ''
    const name = nameOf(cell)
    if (!name) {
      problems.noName++
      continue
    }
    const { status, isKnown } = statusOf(cell('status'))
    if (!isKnown) problems.badStatus++
    const { address, isComplete } = addressOf(cell)
    if (address.address && !isComplete) problems.badAddress++

    const answers: NonNullable<Row['answers']> = {}
    for (const field of fields.filter(({ id }) => cell(id))) {
      const answer = toAnswer(cell(field.id), field)
      if (answer === null) problems.badAnswer++
      else answers[field.id] = answer
    }
    people.push({ name, status, answers, ...(isComplete && { address }) })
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
