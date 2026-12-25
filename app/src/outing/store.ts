import { ApiError, call, type Output } from '../lib/api'
import { observable } from '../lib/observable'
import { getSession, onSession } from '../lib/session'
import { storage } from '../lib/storage'
import { uuid } from '../lib/uuid'

export type Outing = Output<'getOuting'>
export type House = Outing['houses'][number]
export type Visit = Outing['visits'][number] & { sent: boolean; removed?: boolean }

type State = {
  /** Kept on the phone only while the outing runs. */
  outing: Outing | null
  /** The outing being walked. Empty when only looking back at a finished one, which is never saved here. */
  outingId: string | null
  /** Newest first. */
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

const {
  get: outingState,
  set: update,
  use: useOuting,
} = observable(storage, 'outing', empty, ({ outing, outingId, visits, email, church }) =>
  outingId ? { outing, outingId, visits, email, church } : null,
)
export { outingState, useOuting }

const isOver = ({ endsAt }: Outing) => Date.parse(endsAt) < Date.now()
const unsent = (visits: Visit[]) => visits.filter(({ sent }) => !sent)
export const useUnsent = () => unsent(useOuting().visits).length
/** The visit to a house. Yours comes first when someone else went too. */
export function visitAt(visits: Visit[], houseId: string) {
  const here = visits.filter((visit) => visit.houseId === houseId && !visit.removed)
  return here.find(({ mine }) => mine) ?? here[0]
}

export type HouseState = 'barred' | 'open' | 'skip' | 'visited'

/** Whether to knock at a house, for the map and the tracker. */
export function stateOf(house: House, visits: Visit[]): HouseState {
  const visit = visitAt(visits, house.id)
  if (house.doNotVisit || visit?.result === 'do_not_return') return 'barred'
  if (visit || house.visited) return 'visited'
  return house.skip ? 'skip' : 'open'
}

/** The download in progress. One that has been replaced is ignored when it arrives. */
let download: symbol | null = null

/** Signing out or changing church erases the outing. A sign-in that ran out does not, so nothing is lost. */
function eraseIfNotMine() {
  const mine = getSession()
  const { outing, outingId, email, church } = outingState()
  if (!outing && !outingId) return
  if (mine.email === email && (!mine.church || mine.church === church)) return
  update(empty)
}

/** Downloads the outing, keeping any visits this phone has not sent yet. */
export async function openOuting(id: string) {
  const { outingId } = outingState()
  const isOther = !!outingId && outingId !== id
  if (isOther) {
    await send()
    if (unsent(outingState().visits).length) {
      throw new Error('Visits from your last outing are still waiting for a signal.')
    }
  }
  const current = Symbol(id)
  download = current
  const { email, church } = getSession()
  const isWanted = () => download === current && getSession().email === email && getSession().church === church
  try {
    const before = outingState().visits
    const outing = await call('getOuting', { id })
    if (!isWanted()) return
    const { visits } = outingState()
    const waiting = isOther ? [] : unsent(visits)
    const sent = outing.visits
      .filter((visit) => !waiting.some((mine) => mine.id === visit.id))
      .map((visit) => ({ ...visit, sent: true }))
    update({
      outing,
      outingId: isOver(outing) && !waiting.length ? null : id,
      // A house marked during the download is newer than what came back.
      visits: !isOther && visits !== before ? visits : [...waiting, ...sent],
      email,
      church,
      offline: false,
      problem: null,
    })
  } catch (error) {
    if (!isWanted()) return
    if (error instanceof ApiError || outingState().outingId !== id) throw error
    update({ offline: true })
  } finally {
    if (download === current) download = null
  }
}

/** Marks a house as visited, with what is handed out at every house. Does nothing when it already is, or should be skipped. */
export function mark(house: House) {
  const { outing, visits } = outingState()
  if (house.doNotVisit || house.skip || visitAt(visits, house.id) || !outing) return
  const answers = Object.fromEntries(
    outing.defaults.filter(({ value }) => value !== null).map(({ id, value }) => [id, value]),
  )
  const visitedAt = new Date().toISOString()
  update({
    visits: [{ id: uuid(), houseId: house.id, visitedAt, result: null, answers, mine: true, sent: false }, ...visits],
  })
  void send()
}

export function change(id: string, changes: Partial<Pick<Visit, 'answers' | 'houseId' | 'removed' | 'result'>>) {
  const { outing, visits } = outingState()
  const visit = visits.find((one) => one.id === id)
  if (!visit) return
  const after = { ...visit, ...changes, sent: false }
  const isAllowedAgain =
    visit.result === 'do_not_return' &&
    (after.result !== visit.result || after.houseId !== visit.houseId || after.removed)
  update({
    visits: visits.map((one) => (one === visit ? after : one)),
    ...(isAllowedAgain && outing && { outing: allow(outing, visit.houseId) }),
  })
  void send()
}

const allow = (outing: Outing, houseId: string): Outing => ({
  ...outing,
  houses: outing.houses.map((house) => (house.id === houseId ? { ...house, doNotVisit: false } : house)),
})

/** Gives up on visits the server refuses, such as after someone was taken off the outing. */
export function discard() {
  const { outing, visits } = outingState()
  update(outing ? { visits: visits.filter(({ sent }) => sent), problem: null } : empty)
}

let sending: Promise<void> | null = null

/** Sends whatever is waiting. Safe to call at any time, and safe to repeat after a lost connection. */
const send = () =>
  (sending ??= sendAll().finally(() => {
    sending = null
  }))

async function sendAll() {
  const { outingId, church } = outingState()
  const session = getSession()
  if (!outingId || !session.token || session.church !== church) return
  const refused = new Set<Visit>()
  let problem: string | null = null
  let size = 200
  for (;;) {
    const batch = unsent(outingState().visits)
      .filter((visit) => !refused.has(visit))
      .slice(0, size)
    if (!batch.length) break
    try {
      await sendBatch(outingId, batch)
    } catch (error) {
      if (!(error instanceof ApiError)) {
        update({ offline: true })
        return
      }
      // Being signed out or a server fault can clear up, so everything stays on the phone.
      if (error.status === 401 || error.status >= 500) {
        update({ offline: false, problem: error.message })
        return
      }
      // Something in the batch was refused. Send one at a time, so it does not hold up the rest.
      size = 1
      const [visit, ...others] = batch
      if (visit && !others.length) {
        refused.add(visit)
        problem = error.message
      }
    }
    if (outingState().outingId !== outingId) return
  }
  const { outing, visits } = outingState()
  update(outing || unsent(visits).length ? { offline: false, problem } : empty)
}

/** Removals go first, so a house can be marked again. */
async function sendBatch(outingId: string, batch: Visit[]) {
  for (const { id, removed } of batch) if (removed) await call('removeVisit', { id })
  const visits = batch
    .filter(({ removed }) => !removed)
    .map(({ id, houseId, visitedAt, result, answers }) => ({ id, houseId, visitedAt, result, answers }))
  if (visits.length) await call('uploadVisits', { outingId, visits })
  // A visit changed while it was being sent is a new object, so it stays waiting for the next round.
  update({
    visits: outingState()
      .visits.filter((visit) => !(visit.removed && batch.includes(visit)))
      .map((visit) => (batch.includes(visit) ? { ...visit, sent: true } : visit)),
  })
}

/** Erases the houses from this phone. Visits not sent yet stay until they are. */
export async function finish() {
  download = null
  update({ outing: null, visits: unsent(outingState().visits) })
  await send()
}

/** Every half minute: send, erase once the outing is over, and see what other volunteers have done. */
async function refresh() {
  const { outing, outingId } = outingState()
  if (outing && outingId && isOver(outing)) {
    await finish()
    return
  }
  await send()
  const now = outingState()
  if (now.outing && !download && !unsent(now.visits).length) await openOuting(now.outing.id).catch(() => {})
}

onSession(eraseIfNotMine)
eraseIfNotMine()
setInterval(() => void refresh(), 30_000)
void refresh()
