import { randomUUID } from 'node:crypto'
import { beforeAll, expect, test } from 'vitest'
import type { Role } from '../src/actions/church.ts'
import type { ActionName, Input } from '../src/api.ts'
import { at, days, fieldNamed, find, homeOf, makeChurch } from './helpers.ts'

const roles: Role[] = ['pastor', 'admin', 'visitation', 'attendance', 'outreach']
const soon = (hours: number) => days(hours / 24)
const oak = at('12 Oak St')

let it: Awaited<ReturnType<typeof makeChurch>>
let person: string
let house: string
let gathering: string
let outing: string
let phone: string
let handedOut: string

beforeAll(async () => {
  it = await makeChurch()
  const { pastor } = it.as
  phone = await fieldNamed(pastor, 'Phone')
  handedOut = await fieldNamed(pastor, 'Handed out')
  person = (
    await pastor('savePerson', { name: 'Ann Lee', status: 'member', answers: { [phone]: '555-0101' }, address: oak })
  ).id
  house = await homeOf(pastor, person)
  await pastor('updateHouse', { id: house, location: { lon: -84.19, lat: 39.76 } })
  await pastor('assignVisit', { personId: person, userId: it.ids.visitation, startsAt: soon(24) })
  gathering = (await pastor('saveGathering', { name: 'Sunday', startsAt: soon(0) })).id
  const form = find(await pastor('listForms'))
  outing = (
    await pastor('saveOuting', {
      name: 'Walk',
      startsAt: soon(-1),
      endsAt: soon(1),
      formId: form.id,
      volunteerIds: [it.ids.outreach],
      houseIds: [house],
      defaults: { [handedOut]: 'Booklet' },
    })
  ).id
})

const emptyOuting = () => ({
  name: 'X',
  startsAt: soon(1),
  endsAt: soon(2),
  formId: null,
  volunteerIds: [],
  houseIds: [],
})
/** Someone new, whom the visitation worker is asked to visit. */
async function newVisit() {
  const { id: personId } = await it.as.pastor('savePerson', { name: 'Vera' })
  await it.as.pastor('assignVisit', { personId, userId: it.ids.visitation })
  return { id: find(await it.as.pastor('listVisits'), (visit) => visit.personId === personId).id }
}

type Rule<K extends ActionName> = {
  input?: () => Input<K> | Promise<Input<K>>
  allowed?: Role[]
  sees?: Partial<Record<Role, unknown>>
}
/**
 * Who may use each action. `sees` counts rows for lists that filter instead of refusing.
 * This does not compile until every action has a rule.
 */
const rules: { [K in ActionName]: Rule<K> } = {
  churches: { sees: { pastor: 1, admin: 1, visitation: 1, attendance: 1, outreach: 1 } },
  getChurch: {},
  saveChurch: { input: () => ({ absenceWeeks: 3 }), allowed: ['pastor'] },
  disconnectAssistants: {},
  allowAssistants: { input: () => ({ allow: true }), allowed: ['pastor'] },
  listStaff: { sees: { pastor: 5, admin: 5, visitation: 1, attendance: 1, outreach: 1 } },
  setStaff: { input: () => ({ email: 'x@example.com', name: 'X', roles: ['admin'] }), allowed: ['pastor'] },
  listFields: {},
  saveField: {
    input: () => ({ appliesTo: 'person', name: randomUUID(), type: 'text', visibleTo: ['pastor', 'admin'] }),
    allowed: ['pastor', 'admin'],
  },
  listPeople: { sees: { pastor: 1, admin: 1, visitation: 1, attendance: 0, outreach: 0 } },
  getPerson: { input: () => ({ id: person }), allowed: ['pastor', 'admin', 'visitation'] },
  savePerson: { input: () => ({ id: person, status: 'member' }), allowed: ['pastor', 'admin'] },
  addNote: { input: () => ({ personId: person, body: 'Hello' }), allowed: ['pastor', 'visitation'] },
  listAbsent: { sees: {} },
  snoozeAbsence: { input: () => ({ personId: person, weeks: 1 }), allowed: ['pastor', 'admin'] },
  getHouse: { input: () => ({ id: house }), allowed: ['pastor', 'admin', 'visitation', 'outreach'] },
  updateHouse: { input: () => ({ id: house, doNotVisit: false }), allowed: ['pastor', 'admin'] },
  searchAddresses: { input: () => ({ text: '12 O' }) },
  listGatherings: { sees: { pastor: 1, admin: 1, attendance: 1 } },
  saveGathering: { input: () => ({ id: gathering, name: 'Sunday', startsAt: soon(0) }), allowed: ['pastor', 'admin'] },
  getRoster: { input: () => ({ gatheringId: gathering }), sees: { pastor: 1, admin: 1, attendance: 1 } },
  markAttendance: {
    input: () => ({ gatheringId: gathering, personId: person, present: true }),
    allowed: ['pastor', 'admin', 'attendance'],
  },
  listPins: { sees: { pastor: 1, admin: 1, visitation: 1 } },
  listVisits: { sees: { pastor: 1, admin: 1, visitation: 1 } },
  assignVisit: {
    input: () => ({ personId: person, userId: it.ids.visitation, startsAt: soon(24) }),
    allowed: ['pastor', 'admin'],
  },
  listOutings: { sees: { pastor: 1, admin: 1, outreach: 1 } },
  listForms: { sees: { pastor: 1, admin: 1, outreach: 1 } },
  saveForm: { input: () => ({ name: 'Survey 2', fieldIds: [] }), allowed: ['pastor', 'admin'] },
  getOuting: { input: () => ({ id: outing }), allowed: ['pastor', 'admin', 'outreach'] },
  housesInside: {
    input: () => ({
      outline: [
        { lon: -85, lat: 39 },
        { lon: -84, lat: 39 },
        { lon: -84, lat: 40 },
        { lon: -85, lat: 40 },
      ],
    }),
    sees: { pastor: 1, admin: 1, visitation: 1, outreach: 1 },
  },
  uploadVisits: {
    input: () => ({
      outingId: outing,
      visits: [{ id: randomUUID(), houseId: house, visitedAt: soon(0), result: 'talked', answers: {} }],
    }),
    allowed: ['pastor', 'admin', 'outreach'],
  },
  addMissingHouse: {
    input: () => ({ outingId: outing, ...oak, address: '99 New St', lon: -84, lat: 39 }),
    allowed: ['outreach'],
  },
  listSuggestions: { input: () => ({}), sees: {} },
  getCalendar: {},
  importPeople: { input: () => ({ rows: [{ name: 'Zed' }] }), allowed: ['pastor', 'admin'] },
  exportAll: { allowed: ['pastor'] },
  listLog: { sees: { pastor: expect.any(Number) } },
  canCreateChurch: {},
  createChurch: { input: () => ({ name: 'Another', pastor: 'Someone' }) },
  // These leave something behind, so they come after the counts above.
  addVisitor: {
    input: () => ({ gatheringId: gathering, personId: randomUUID(), name: 'New' }),
    allowed: ['pastor', 'admin', 'attendance'],
  },
  saveOuting: {
    input: emptyOuting,
    allowed: ['pastor', 'admin'],
  },
  planRoute: { input: () => ({ personIds: [person] }) },
  findMeetingPlace: {
    input: () => ({ personIds: [person, person] }),
    sees: { pastor: 2, admin: 2, visitation: 2 },
  },
  completeVisit: { input: () => ({ id: randomUUID() }) },
  removeVisit: { input: () => ({ id: randomUUID() }) },
  settleSuggestions: { input: () => ({ ids: [randomUUID()] }) },
  connectGoogle: { input: () => ({ code: 'x', state: 'x.x' }), allowed: [] },
  resetCalendar: {},
  archiveField: {
    input: () =>
      it.as.pastor('saveField', {
        appliesTo: 'house',
        name: randomUUID(),
        type: 'text',
        visibleTo: ['pastor', 'admin'],
      }),
    allowed: ['pastor', 'admin'],
  },
  deletePerson: { input: () => it.as.pastor('savePerson', { name: 'Gone' }), allowed: ['pastor', 'admin'] },
  deleteGathering: {
    input: () => it.as.pastor('saveGathering', { name: randomUUID(), startsAt: soon(0) }),
    allowed: ['pastor', 'admin'],
  },
  cancelVisit: { input: newVisit, allowed: ['pastor', 'admin'] },
  deleteOuting: { input: () => it.as.pastor('saveOuting', emptyOuting()), allowed: ['pastor', 'admin'] },
}

test.each(Object.entries(rules))('%s', async (name, { input, allowed = roles, sees }) => {
  const outcome = async (role: Role) => {
    try {
      const result = await it.as[role](name as ActionName, await input?.())
      return sees && Array.isArray(result) ? result.length : 'allowed'
    } catch (error) {
      if (String(error).includes('403')) return 'refused'
      throw error
    }
  }
  const found: Record<string, unknown> = {}
  for (const role of roles) found[role] = await outcome(role)
  const expected = (role: Role) => (sees ? (sees[role] ?? 0) : allowed.includes(role) ? 'allowed' : 'refused')
  expect(found).toEqual(Object.fromEntries(roles.map((role) => [role, expected(role)])))
})
