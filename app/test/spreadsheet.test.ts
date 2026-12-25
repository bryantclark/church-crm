import { expect, test } from 'vitest'
import { guessTargets, readSheet, toPeople, toSheet } from '../src/lib/spreadsheet.ts'

const fields = [
  { id: 'p', name: 'Phone', type: 'phone' as const, options: [] },
  { id: 'b', name: 'Birthday', type: 'date' as const, options: [] },
  { id: 't', name: 'Best time to visit', type: 'choice' as const, options: ['Mornings', 'Evenings'] },
]
const sheet = `\uFEFFFirst Name,Last Name,Cell phone,Street Address,City,State,Zip,Birthday,Best time to visit
Mabel,Stroud,555-0126,"424 Birch St, Rear",Dayton,oh,45402-1234,12/2/1950,evenings
Bo,,,,,,,not a date,
,,555-0000,,,,,,
Cy,Lee,,9 Elm St,Dayton,,,,`

test('reads a messy spreadsheet', () => {
  const { columns, rows } = readSheet(sheet)
  const targets = guessTargets(columns, fields)
  expect(targets).toEqual(['first', 'last', 'p', 'address', 'city', 'state', 'zip', 'b', 't'])
  const { people, problems } = toPeople(rows, targets, fields)
  expect(people).toEqual([
    {
      name: 'Mabel Stroud',
      status: 'member',
      answers: { p: '555-0126', b: '1950-12-02', t: 'Evenings' },
      address: { address: '424 Birch St, Rear', unit: '', city: 'Dayton', state: 'OH', zip: '45402' },
    },
    { name: 'Bo', status: 'member', answers: {} },
    { name: 'Cy Lee', status: 'member', answers: {} },
  ])
  expect(problems).toEqual({ noName: 1, badAddress: 1, badAnswer: 1, badStatus: 0 })
})

test('does not guess when a cell is unclear', () => {
  const asked = [
    { id: 'b', name: 'Birthday', type: 'date' as const, options: [] },
    { id: 's', name: 'Serving', type: 'multi_choice' as const, options: ['Choir', 'Ushers'] },
    { id: 'n', name: 'Pledge', type: 'number' as const, options: [] },
  ]
  const { people, problems } = toPeople(
    [
      ['Al', 'Non-member', '12/2/38', 'Choir; Nursery', '1,200'],
      ['Bea', 'Guest', '5/6/08', 'choir, ushers', 'lots'],
      ['Cy', 'Members', '', '', ''],
    ],
    ['name', 'status', 'b', 's', 'n'],
    asked,
  )
  expect(people.map(({ status }) => status)).toEqual(['visitor', 'visitor', 'member'])
  expect(people.map(({ answers }) => answers)).toEqual([
    { b: '1938-12-02', n: 1200 },
    { b: '2008-05-06', s: ['Choir', 'Ushers'] },
    {},
  ])
  expect(problems).toEqual({ noName: 0, badAddress: 0, badAnswer: 2, badStatus: 1 })
})

test('writes a spreadsheet that cannot run formulas', () => {
  const text = toSheet({
    person: [{ id: 'person', name: '=HYPERLINK("x")', status: 'member' }],
    house: [{ id: 'house', address: '1 Elm St', unit: '', city: 'Dayton', state: 'OH', zip: '45402' }],
    residence: [{ personId: 'person', houseId: 'house' }],
    field: [{ id: 'phone', name: 'Phone', appliesTo: 'person' }],
    field_value: [{ personId: 'person', fieldId: 'phone', value: '555' }],
  })
  expect(text).toContain(`"'=HYPERLINK(""x"")",member,1 Elm St,,Dayton,OH,45402,555`)
})

test.each([
  [['First Name', 'Middle Name', 'Last Name'], ['Mabel', 'Ann', 'Stroud'], 'Mabel Stroud'],
  [['first_name', 'last_name'], ['Mabel', 'Stroud'], 'Mabel Stroud'],
  [['Member', 'Member Since', 'First Visit'], ['Mabel Stroud', '2010', 'May'], 'Mabel Stroud'],
  [['Full Name', 'Last Name'], ['Mabel Stroud', 'Stroud'], 'Mabel Stroud'],
  [['Name', 'Surname'], ['Mabel', 'Stroud'], 'Mabel Stroud'],
  [['Full name', 'First'], ['Mabel Stroud', 'Mabel'], 'Mabel Stroud'],
])('finds the name under %s', (columns, row, name) => {
  expect(toPeople([row], guessTargets(columns, []), []).people).toMatchObject([{ name }])
})

test.each([
  ['5/20', null],
  ['May 20', null],
  ['1998', null],
  ['May 20, 1998', '1998-05-20'],
  ['20 May 98', '1998-05-20'],
  ['1998-05-20', '1998-05-20'],
])('the birthday %s', (text, date) => {
  const birthday = { id: 'b', name: 'Birthday', type: 'date' as const, options: [] }
  const { people } = toPeople([['Al', text]], ['name', 'b'], [birthday])
  expect(people[0]?.answers).toEqual(date ? { b: date } : {})
})
