import type { VisitResult } from '@church-cards/server/actions'
import { useSyncExternalStore } from 'react'
import { ApiError, call, type Output } from '../lib/api'
import { storage } from '../lib/storage'
import { uuid } from '../lib/uuid'

type Outing = Output<'getOuting'>
export type House = Outing['houses'][number]
export type Visit = {
  id: string; houseId: string; visitedAt: string; result: VisitResult | null; answers: Record<string, unknown>
  mine: boolean; sent: boolean; removed?: boolean
}
type State = {
  /** Kept on the phone only while the outing runs. */
  outing: Outing | null
  outingId: string | null
  visits: Visit[]
  offline: boolean
  problem: string | null
}

const empty: State = { outing: null, outingId: null, visits: [], offline: false, problem: null }
const saved = storage.get('outing')
let state: State = saved ? { ...empty, ...JSON.parse(saved) } : empty
const listeners = new Set<() => void>()

function update(changes: Partial<State>) {
  state = { ...state, ...changes }
  const { outing, outingId, visits } = state
  storage.set('outing', outingId ? JSON.stringify({ outing, outingId, visits }) : null)
  listeners.forEach((listener) => listener())
}

export const outingState = () => state
export const useOuting = () => useSyncExternalStore((listener) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}, outingState)

const isOver = () => !!state.outing && Date.parse(state.outing.endsAt) < Date.now()
const waiting = () => state.visits.filter(({ sent }) => !sent)

/** Downloads the outing, keeping any visits this phone has not sent yet. */
export async function openOuting(id: string) {
  if (state.outingId && state.outingId !== id) {
    await send()
    if (waiting().length) throw new Error('Visits from your last outing are still waiting for a signal.')
    update(empty)
  }
  try {
    const outing = await call('getOuting', { id })
    const unsent = waiting()
    const sent = outing.visits.filter((visit) => !unsent.some((mine) => mine.id === visit.id)).map((visit) => ({ ...visit, sent: true }))
    update({ outing, outingId: id, visits: [...unsent, ...sent], offline: false, problem: null })
  } catch (error) {
    if (error instanceof ApiError || state.outingId !== id) throw error
    update({ offline: true })
  }
}

/** Marks a house as visited, with what is handed out at every house. Does nothing when it already is, or should be skipped. */
export function mark(house: House) {
  if (house.doNotVisit || house.skip || visitAt(house.id) || !state.outing) return
  const answers = Object.fromEntries(state.outing.defaults.filter(({ value }) => value !== null).map(({ id, value }) => [id, value]))
  update({
    visits: [{ id: uuid(), houseId: house.id, visitedAt: new Date().toISOString(), result: null, answers, mine: true, sent: false }, ...state.visits],
  })
  void send()
}

export const visitAt = (houseId: string) => state.visits.find((visit) => visit.houseId === houseId && !visit.removed)

export function change(id: string, changes: Partial<Pick<Visit, 'houseId' | 'result' | 'answers' | 'removed'>>) {
  update({ visits: state.visits.map((visit) => (visit.id === id ? { ...visit, ...changes, sent: false } : visit)) })
  void send()
}

/** Gives up on visits the server refuses, such as after someone was taken off the outing. */
export const discard = () => update(state.outing ? { visits: state.visits.filter(({ sent }) => sent), problem: null } : empty)

let sending: Promise<void> | null = null

/** Sends whatever is waiting. Safe to call at any time, and safe to repeat after a lost connection. */
export const send = () => (sending ??= sendNow().finally(() => { sending = null }))

async function sendNow() {
  const { outingId } = state
  while (outingId && state.outingId === outingId && waiting().length) {
    const batch = waiting().slice(0, 200)
    try {
      const visits = batch.filter(({ removed }) => !removed).map(({ sent, removed, mine, ...visit }) => visit)
      if (visits.length) await call('uploadVisits', { outingId, visits: visits as never })
      for (const { id, removed } of batch) if (removed) await call('removeVisit', { id })
    } catch (error) {
      // Being signed out or a server fault can clear up, so the visits stay on the phone either way.
      return update(error instanceof ApiError ? { offline: false, problem: error.message } : { offline: true })
    }
    // A visit changed while it was being sent is a new object, so it stays waiting for the next round.
    update({
      visits: state.visits.filter((visit) => !(visit.removed && batch.includes(visit)))
        .map((visit) => (batch.includes(visit) ? { ...visit, sent: true } : visit)),
      offline: false, problem: null,
    })
  }
  if (outingId && !state.outing && !waiting().length) update(empty)
}

/** Erases the houses from this phone. Visits not sent yet stay until they are. */
export async function finish() {
  update({ outing: null, visits: waiting() })
  await send()
}

/** Every half minute: send, erase once the outing is over, and see what other volunteers have done. */
export async function refresh() {
  if (isOver()) return finish()
  await send()
  if (state.outing && !waiting().length) await openOuting(state.outing.id).catch(() => {})
}

setInterval(() => void refresh(), 30_000)
void refresh()
