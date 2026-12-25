import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { dayTime } from '../../lib/format'
import { useMe } from '../../lib/roles'
import { useNow } from '../../lib/useNow'
import { Finished } from '../../outing/Finished'
import { LiveOuting } from '../../outing/LiveOuting'
import { openOuting, useOuting, type Outing, type Visit } from '../../outing/store'
import { Button, Notice, Panel, Screen, T } from '../../ui'

export default function OutingPage() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { outing, visits } = useOuting()
  const now = useNow()
  const [error, setError] = useState<string>()
  // Finishing erases the outing. Only the visits are remembered here, to show how it went.
  const [last, setLast] = useState<{ visits: Visit[]; endsAt: string }>()
  const open = useCallback(() => {
    openOuting(id).then(
      () => setError(undefined),
      (reason: Error) => setError(reason.message),
    )
  }, [id])
  useEffect(open, [open])

  const current = outing?.id === id ? outing : null
  if (current && last?.visits !== visits) setLast({ visits, endsAt: current.endsAt })

  if (current?.houses.length) return <LiveOuting outing={current} error={error} />
  if (current) return <NoHouses outing={current} now={now} />
  if (last) {
    return (
      <Finished
        visits={last.visits.filter((visit) => visit.mine && !visit.removed)}
        onBack={Date.parse(last.endsAt) > now ? open : undefined}
      />
    )
  }
  return (
    <Screen back title="Outing">
      {error && <Notice>{error}</Notice>}
    </Screen>
  )
}

function NoHouses({ outing: { id, name, startsAt }, now }: { outing: Outing; now: number }) {
  const { lead } = useMe()
  const reason = lead ? 'This outing has no houses yet.' : 'This outing is over.'
  return (
    <Screen back title={name} width={640}>
      <Panel pad>
        <T>{Date.parse(startsAt) > now ? `Starts ${dayTime(startsAt)}. The houses show up here then.` : reason}</T>
      </Panel>
      {lead && <Button title="Change the outing" onPress={() => router.push(`/plan?id=${id}`)} />}
    </Screen>
  )
}
