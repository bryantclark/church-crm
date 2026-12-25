import { router } from 'expo-router'
import { useAction } from '../lib/api'
import { dayTime, plural, time } from '../lib/format'
import { useMe } from '../lib/roles'
import { useNow } from '../lib/useNow'
import { discard, useOuting } from '../outing/store'
import { Button, Grow, Item, Link, List, Notice, Problem, Row, Screen, Stack, T } from '../ui'

export default function Outings() {
  const { lead } = useMe()
  const { data: outings, error } = useAction('listOutings')
  const { outing, outingId, visits, problem } = useOuting()
  const now = useNow()
  const group = (title: string, keep: (startsAt: number, endsAt: number) => boolean) => {
    const items = (outings ?? []).filter(({ startsAt, endsAt }) => keep(Date.parse(startsAt), Date.parse(endsAt)))
    return (
      items.length > 0 && (
        <Stack gap={8}>
          <T as="h3">{title}</T>
          <List
            items={items}
            render={({ id, name, startsAt, endsAt, houses, visited }, first) => (
              <Item key={id} first={first} next onPress={() => router.push(`/outing/${id}`)}>
                <Grow>
                  <T as="name">{name}</T>
                  <T as="small">
                    {dayTime(startsAt)} to {time(endsAt)}
                  </T>
                  <T as="small">{houses > 0 && `${visited} of ${plural(houses, 'house')} visited`}</T>
                </Grow>
              </Item>
            )}
          />
        </Stack>
      )
    )
  }
  return (
    <Screen title="Outings" width={760}>
      {outing && error && (
        <Button
          kind="main"
          big
          title={`Keep going with ${outing.name}`}
          onPress={() => router.push(`/outing/${outing.id}`)}
        />
      )}
      {!outing && outingId && (
        <Notice>{`${plural(visits.length, 'visit')} waiting for a signal. Keep the app installed until they send.`}</Notice>
      )}
      {!outing && problem && (
        <Row>
          <Grow>
            <T>{problem}</T>
          </Grow>
          <Link title="Discard them" onPress={discard} />
        </Row>
      )}
      <Problem error={error} />
      {group('Happening now', (start, end) => start <= now && end > now)}
      {group('Coming up', (start) => start > now)}
      {group('Finished', (_, end) => end <= now)}
      {outings?.length === 0 && (
        <T>{lead ? 'No outings yet.' : 'You are not on an outing yet. It shows up here once someone adds you.'}</T>
      )}
      {lead && (
        <Row>
          <Button kind="main" title="Plan an outing" onPress={() => router.push('/plan')} />
        </Row>
      )}
    </Screen>
  )
}
