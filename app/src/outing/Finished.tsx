import { router } from 'expo-router'
import { keysOf, plural, resultNames } from '../lib/format'
import { Bar, Button, Grow, Notice, Panel, Row, Screen, Stack, T } from '../ui'
import { useOuting, type Visit } from './store'

/** What one volunteer got done, once the houses are gone from their phone. */
export function Finished({ visits, onBack }: { visits: Visit[]; onBack?: () => void }) {
  const { outingId, visits: waiting } = useOuting()
  const count = (result: Visit['result']) => visits.filter((visit) => visit.result === result).length
  const tally = [
    ...keysOf(resultNames).map((result) => ({ name: resultNames[result], total: count(result) })),
    { name: 'Visited, no result', total: count(null) },
  ]
  return (
    <Screen title={`${plural(visits.length, 'house')} visited`} width={640}>
      <Panel pad>
        {tally.map(({ name, total }) => (
          <Stack key={name} gap={7}>
            <Row>
              <Grow>
                <T>{name}</T>
              </Grow>
              <T weight={600}>{total}</T>
            </Row>
            <Bar share={visits.length ? total / visits.length : 0} />
          </Stack>
        ))}
        {outingId && waiting.length > 0 && (
          <Notice>{`${plural(waiting.length, 'visit')} will send when your signal returns.`}</Notice>
        )}
        <T as="small">The house list has been erased from this device. Your path was never saved.</T>
        {onBack && <Button title="Go back, I'm not done" onPress={onBack} />}
        <Button kind="main" title="Done" onPress={() => router.replace('/outings')} />
      </Panel>
    </Screen>
  )
}
