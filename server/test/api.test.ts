import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, test } from 'vitest'
import type { Role } from '../src/actions/church.ts'
import * as actions from '../src/actions/index.ts'
import { app, caller, makeChurch, post, signIn } from './helpers.ts'

const roles: Role[] = ['pastor', 'admin', 'visitation', 'attendance', 'outreach']
const soon = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString()
const oak = { address: '12 Oak St', city: 'Dayton', state: 'OH', zip: '45402' }

let it: Awaited<ReturnType<typeof makeChurch>>
let person: string, house: string, gathering: string, outing: string, phone: string, handedOut: string

beforeAll(async () => {
  it = await makeChurch()
  const { pastor } = it.as
  const fields = await pastor('listFields')
  phone = fields.find((f: any) => f.name === 'Phone').id
  handedOut = fields.find((f: any) => f.name === 'Handed out').id
  person = (
    await pastor('savePerson', { name: 'Ann Lee', status: 'member', answers: { [phone]: '555-0101' }, address: oak })
  ).id
  house = (await pastor('getPerson', { id: person })).houses[0].id
  await pastor('updateHouse', { id: house, location: { lon: -84.19, lat: 39.76 } })
  await pastor('assignVisit', { personId: person, userId: it.ids.visitation, startsAt: soon(24) })
  gathering = (await pastor('saveGathering', { name: 'Sunday', startsAt: soon(0) })).id
  const [form] = await pastor('listForms')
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

/** Who may use each action. `sees` counts rows for lists that filter instead of refusing. */
const rules: Record<string, { input?: () => unknown; allowed?: Role[]; sees?: Partial<Record<Role, number>> }> = {
  churches: { sees: { pastor: 1, admin: 1, visitation: 1, attendance: 1, outreach: 1 } },
  getChurch: {},
  saveChurch: { input: () => ({ absenceWeeks: 3 }), allowed: ['pastor'] },
  allowAssistants: { input: () => ({ allow: true }), allowed: ['pastor'] },
  listStaff: { sees: { pastor: 5, admin: 5, visitation: 1, attendance: 1, outreach: 1 } },
  setStaff: { input: () => ({ email: 'x@example.com', name: 'X', roles: ['admin'] }), allowed: ['pastor'] },
  listFields: {},
  saveField: {
    input: () => ({ appliesTo: 'person', name: randomUUID(), type: 'text', visibleTo: ['pastor', 'admin'] }),
    allowed: ['pastor', 'admin'],
  },
  archiveField: { input: () => ({ id: randomUUID() }), allowed: [] },
  listPeople: { sees: { pastor: 1, admin: 1, visitation: 1, attendance: 0, outreach: 0 } },
  getPerson: { input: () => ({ id: person }), allowed: ['pastor', 'admin', 'visitation'] },
  savePerson: { input: () => ({ id: person, status: 'member' }), allowed: ['pastor', 'admin'] },
  deletePerson: { input: () => ({ id: randomUUID() }), allowed: [] },
  addNote: { input: () => ({ personId: person, body: 'Hello' }), allowed: ['pastor', 'visitation'] },
  listAbsent: { sees: {} },
  snoozeAbsence: { input: () => ({ personId: person, weeks: 1 }), allowed: ['pastor', 'admin'] },
  getHouse: { input: () => ({ id: house }), allowed: ['pastor', 'admin', 'visitation', 'outreach'] },
  updateHouse: { input: () => ({ id: house, doNotVisit: false }), allowed: ['pastor', 'admin'] },
  searchAddresses: { input: () => ({ text: '12 O' }) },
  listGatherings: { sees: { pastor: 1, admin: 1, attendance: 1 } },
  saveGathering: { input: () => ({ id: gathering, name: 'Sunday', startsAt: soon(0) }), allowed: ['pastor', 'admin'] },
  deleteGathering: { input: () => ({ id: randomUUID() }), allowed: [] },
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
  cancelVisit: { input: () => ({ id: randomUUID() }), allowed: [] },
  listOutings: { sees: { pastor: 1, admin: 1, outreach: 1 } },
  listForms: { sees: { pastor: 1, admin: 1, outreach: 1 } },
  saveForm: { input: () => ({ name: 'Survey 2', fieldIds: [] }), allowed: ['pastor', 'admin'] },
  getOuting: { input: () => ({ id: outing }), allowed: ['pastor', 'admin', 'outreach'] },
  deleteOuting: { input: () => ({ id: randomUUID() }), allowed: [] },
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
  listLog: { sees: { pastor: 1 } },
}

describe('every action as every role', () => {
  for (const [action, { input, allowed = roles, sees }] of Object.entries(rules))
    test.each(roles)(`${action} as %s`, async (role) => {
      const result = it.as[role](action, input?.())
      if (!sees && !allowed.includes(role)) return expect(result).rejects.toThrow('403')
      const rows = await result
      if (sees)
        expect(role === 'pastor' && action === 'listLog' ? Math.min(rows.length, 1) : rows.length).toBe(sees[role] ?? 0)
    })

  test('covers every action', () => {
    const elsewhere = [
      'createChurch',
      'addVisitor',
      'completeVisit',
      'planRoute',
      'findMeetingPlace',
      'saveOuting',
      'removeVisit',
      'settleSuggestions',
      'resetCalendar',
    ]
    expect(
      Object.keys(actions).filter(
        (name) => !rules[name] && !elsewhere.includes(name) && 'run' in (actions as any)[name],
      ),
    ).toEqual([])
  })
})
