import { router } from 'expo-router'
import { useState } from 'react'
import { useAction, useChange, type Output } from '../lib/api'
import { dayTime, nameOf } from '../lib/format'
import { useMe } from '../lib/roles'
import { Button, DateField, Grow, Item, Link, List, Problem, Row, Screen, Sheet, Stack, T } from '../ui'

type Visit = Output<'listVisits'>[number]

export default function Visits() {
  const { lead } = useMe()
  const { data: visits, error } = useAction('listVisits')
  const [timing, setTiming] = useState<Visit>()
  const complete = useChange('completeVisit')
  const cancel = useChange('cancelVisit')
  return (
    <Screen title="Visits" width={760}>
      <Problem error={error ?? complete.error ?? cancel.error} />
      {visits && (
        <List
          items={visits}
          empty="No visits planned."
          render={(visit, first) => (
            <Item key={visit.id} first={first} style={{ flexWrap: 'wrap' }}>
              <Grow style={{ flexBasis: 200 }}>
                <Link
                  title={nameOf(visit.name)}
                  onPress={() => router.push(`/person/${visit.personId}`)}
                  style={{ minHeight: 30 }}
                />
                <T as="small">
                  {lead && `${visit.visitor}. `}
                  {visit.startsAt ? dayTime(visit.startsAt) : 'No time yet'}
                </T>
              </Grow>
              <Row gap={8}>
                {lead && <Button title={visit.startsAt ? 'Move' : 'Set a time'} onPress={() => setTiming(visit)} />}
                <Button kind="main" title="Visited" onPress={() => complete.mutate({ id: visit.id })} />
              </Row>
            </Item>
          )}
        />
      )}
      {!!visits?.length && (
        <Button
          title="Plan a route"
          onPress={() =>
            router.push({
              pathname: '/route',
              params: { people: [...new Set(visits.map(({ personId }) => personId))].join() },
            })
          }
        />
      )}
      <Sheet title={timing ? nameOf(timing.name) : ''} open={!!timing} onClose={() => setTiming(undefined)}>
        {timing && (
          <When
            visit={timing}
            onDone={() => setTiming(undefined)}
            onCancelVisit={() => {
              cancel.mutate({ id: timing.id })
              setTiming(undefined)
            }}
          />
        )}
      </Sheet>
    </Screen>
  )
}

function When({ visit, onDone, onCancelVisit }: { visit: Visit; onDone: () => void; onCancelVisit: () => void }) {
  const [at, setAt] = useState(() =>
    visit.startsAt ? new Date(visit.startsAt) : new Date(new Date().setHours(new Date().getHours() + 1, 0, 0, 0)),
  )
  const save = useChange('assignVisit', onDone)
  return (
    <Stack style={{ padding: 20 }}>
      <Row>
        <DateField title="Date" mode="date" value={at} onChange={setAt} />
        <DateField title="Time" mode="time" value={at} onChange={setAt} />
      </Row>
      <Button
        kind="main"
        title="Save"
        onPress={() => save.mutate({ personId: visit.personId, userId: visit.userId, startsAt: at.toISOString() })}
      />
      <Button kind="danger" title="Cancel this visit" onPress={onCancelVisit} />
      <Problem error={save.error} />
    </Stack>
  )
}
