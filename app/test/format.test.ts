import { expect, test } from 'vitest'
import { initials, isoDay, keysOf, matches, plural, resultNames, toggle, toNumber } from '../src/lib/format.ts'
import { pointOf, splitAddress } from '../src/lib/place.ts'

test.each([
  ['1,200', 1200],
  ['$1,200.50', 1200.5],
  [' 0 ', 0],
  ['', null],
  ['a lot', null],
  ['Infinity', null],
])('"%s" is the number %s', (text, number) => {
  expect(toNumber(text)).toBe(number)
})

test.each([
  ['424 Birch St', '424', 'Birch St'],
  ['12B Oak Ave', '12B', 'Oak Ave'],
  ['Rural Route 2', '', 'Rural Route 2'],
])('splits %s', (address, number, street) => {
  expect(splitAddress(address)).toEqual({ number, street })
})

test('the equator and the prime meridian are places too', () => {
  expect(pointOf({ lon: 0, lat: 0 })).toEqual({ lon: 0, lat: 0 })
  expect(pointOf({ lon: 0, lat: null })).toBeUndefined()
})

test('small words and lists', () => {
  expect([plural(1, 'visit'), plural(0, 'visit'), plural(2, 'person', 'people')]).toEqual([
    '1 visit',
    '0 visits',
    '2 people',
  ])
  expect([initials('Mabel Anne Stroud'), initials(null)]).toEqual(['MA', '?'])
  expect(toggle(toggle(['a'], 'b'), 'a')).toEqual(['b'])
  expect(matches(' birch ', 'Mabel', null, '424 Birch St')).toBe(true)
  expect(keysOf(resultNames)).toContain('do_not_return')
})

test('days are saved the same way on every phone', () => {
  expect(isoDay(new Date(2027, 4, 3, 23, 59))).toBe('2027-05-03')
})
