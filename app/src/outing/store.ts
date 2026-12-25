import type { VisitResult } from '@church-cards/server/actions'
import { useSyncExternalStore } from 'react'
import { ApiError, call, type Output } from '../lib/api'
import { getSession, onSession } from '../lib/session'
import { storage } from '../lib/storage'
import { uuid } from '../lib/uuid'

type Outing = Output<'getOuting'>
export type House = Outing['houses'][number]
export type Visit = {
  id: string
  houseId: string
  visitedAt: string
  result: VisitResult | null
  answers: Record<string, unknown>
  mine: boolean
  sent: boolean
  removed?: boolean
}
type State = {
  /** Kept on the phone only while the outing runs. */
  outing: Outing | null
  /** The outing being walked. Empty when only looking back at a finished one, which is never saved here. */
  outingId: string | null
  visits: Visit[]
  /** Whose visits these are, so they are never sent as someone else's. */
  email: string | null
  church: string | null
  offline: boolean
  problem: string | null
}

const empty: State = {
  outing: null,
  outingId: null,
  visits: [],
  email: null,
  church: null,
  offline: false,
  problem: null,
}
const saved = storage.get('outing')
let state: State = saved ? { ...empty, ...JSON.parse(saved) } : empty
const listeners = new Set<() => void>()

function update(changes: Partial<State>) {
  state = { ...state, ...changes }
  const { outing, outingId, visits, email, church } = state
  storage.set('outing', outingId ? JSON.stringify({ outing, outingId, visits, email, church }) : null)
  listeners.forEach((listener) => listener())
}

export const outingState = () => state
export const useOuting = () =>
  useSyncExternalStore((listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }, outingState)

const isOver = (outing: Outing) => Date.parse(outing.endsAt) < Date.now()
/** Oldest first. */
const waiting = () => state.visits.filter(({ sent }) => !sent).reverse()
export const useUnsent = () => useOuting().visits.filter(({ sent }) => !sent).length

/** Signing out or changing church erases the outing. A sign-in that ran out does not, so nothing is lost. */
function eraseIfNotMine() {
  const { email, church } = getSession()
  if (state !== empty && (email !== state.email || (church && church !== state.church))) update(empty)
}

/** Downloads the outing, keeping any visits this phone has not sent yet. */
export async function openOuting(id: string) {
  const isOther = !!state.outingId && state.outingId !== id
  if (isOther) {
    await send()
    if (waiting().length) throw new Error('Visits from your last outing are still waiting for a signal.')
  }
  try {
    const before = state.visits
    const outing = await call('getOuting', { id })
    const unsent = isOther ? [] : waiting().reverse()
    const sent = outing.visits
      .filter((visit) => !unsent.some((mine) => mine.id === visit.id))
      .map((visit) => ({ ...visit, sent: true }))
    // A house marked during the download is newer than what came back.
    const visits = !isOther && state.visits !== before ? state.visits : [...unsent, ...sent]
    const { email, church } = getSession()
    update({
      outing,
      outingId: isOver(outing) && !unsent.length ? null : id,
      visits,
      email,
      church,
      offline: false,
      problem: null,
    })
  } catch (error) {
    if (error instanceof ApiError || state.outingId !== id) throw error
    update({ offline: true })
  }
}

/** Marks a house as visited, with what is handed out at every house. Does nothing when it already is, or should be skipped. */
export function mark(house: House) {
  if (house.doNotVisit || house.skip || visitAt(house.id) || !state.outing) return
  const answers = Object.fromEntries(
    state.outing.defaults.filter(({ value }) => value !== null).map(({ id, value }) => [id, value]),
  )
  update({
    visits: [
      {
        id: uuid(),
        houseId: house.id,
        visitedAt: new Date().toISOString(),
        result: null,
        answers,
        mine: true,
        sent: false,
      },
      ...state.visits,
    ],
  })
  void send()
}

export const visitAt = (houseId: string) => state.visits.find((visit) => visit.houseId === houseId && !visit.removed)

export function change(id: string, changes: Partial<Pick<Visit, 'houseId' | 'result' | 'answers' | 'removed'>>) {
  const before = state.visits.find((visit) => visit.id === id)!
  const after = { ...before, ...changes, sent: false }
  const undone =
    before.result === 'do_not_return' &&
    (after.result !== before.result || after.houseId !== before.houseId || after.removed)
  update({
    visits: state.visits.map((visit) => (visit === before ? after : visit)),
    outing:
      undone && state.outing
        ? {
            ...state.outing,
            houses: state.outing.houses.map((house) =>
              house.id === before.houseId ? { ...house, doNotVisit: false } : house,
            ),
          }
        : state.outing,
  })
  void send()
}

/** Gives up on visits the server refuses, such as after someone was taken off the outing. */
export const discard = () =>
  update(state.outing ? { visits: state.visits.filter(({ sent }) => sent), problem: null } : empty)

let sending: Promise<void> | null = null

/** Sends whatever is waiting. Safe to call at any time, and safe to repeat after a lost connection. */
export const send = () =>
  (sending ??= sendNow().finally(() => {
    sending = null
  }))

async function sendNow() {
  const { outingId } = state
  const refused = new Set<Visit>()
  let problem: string | null = null
  let size = 200
  const { church, token } = getSession()
  if (!token || church !== state.church) return
  while (outingId && state.outingId === outingId) {
    // Removals go first, so a house can be marked again.
    const batch = waiting()
      .filter((visit) => !refused.has(visit))
      .sort((a, b) => Number(!!b.removed) - Number(!!a.removed))
      .slice(0, size)
    if (!batch.length) break
    try {
      for (const { id, removed } of batch) if (removed) await call('removeVisit', { id })
      const visits = batch.filter(({ removed }) => !removed).map(({ sent, removed, mine, ...visit }) => visit)
      if (visits.length) await call('uploadVisits', { outingId, visits: visits as never })
    } catch (error) {
      if (!(error instanceof ApiError)) return update({ offline: true })
      // Being signed out or a server fault can clear up, so everything stays on the phone.
      if (error.status === 401 || error.status >= 500) return update({ offline: false, problem: error.message })
      // Something in the batch was refused. Send one at a time, so it does not hold up the rest.
      if (batch.length === 1) {
        refused.add(batch[0]!)
        problem = error.message
      }
      size = 1
      continue
    }
    // A visit changed while it was being sent is a new object, so it stays waiting for the next round.
    update({
      visits: state.visits
        .filter((visit) => !(visit.removed && batch.includes(visit)))
        .map((visit) => (batch.includes(visit) ? { ...visit, sent: true } : visit)),
    })
  }
  if (!outingId || state.outingId !== outingId) return
  update(!state.outing && !waiting().length ? empty : { offline: false, problem })
}

/** Erases the houses from this phone. Visits not sent yet stay until they are. */
export async function finish() {
  update({ outing: null, visits: state.visits.filter(({ sent }) => !sent) })
  await send()
}

/** Every half minute: send, erase once the outing is over, and see what other volunteers have done. */
export async function refresh() {
  if (state.outing && state.outingId && isOver(state.outing)) return finish()
  await send()
  if (state.outing && !waiting().length) await openOuting(state.outing.id).catch(() => {})
}

onSession(eraseIfNotMine)
eraseIfNotMine()
setInterval(() => void refresh(), 30_000)
void refresh()
