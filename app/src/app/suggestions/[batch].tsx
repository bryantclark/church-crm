import { useMutation } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { call, queries, useAction, useChange } from '../../lib/api'
import { nameOf } from '../../lib/format'
import { Button, Done, List, Options, Panel, PersonItem, Problem, Row, Screen, Sheet, T } from '../../ui'

/** What an assistant proposed, with real names. Also shown inside Claude. */
export default function Suggestion() {
  const { batch } = useLocalSearchParams<{ batch: string }>()
  const { data, error } = useAction('listSuggestions', { batchId: batch })
  const { data: staff = [] } = useAction('listStaff')
  const [asking, setAsking] = useState(false)
  const settle = useChange('settleSuggestions')
  const assign = useMutation({
    mutationFn: async (userId: string) => {
      for (const { personId } of suggestion!.people) await call('assignVisit', { personId, userId })
      await call('settleSuggestions', { ids })
    },
    onSuccess: () => queries.invalidateQueries(),
  })
  const suggestion = data?.[0]
  if (!data)
    return (
      <Screen back title="Suggestion">
        <Problem error={error} />
      </Screen>
    )
  if (!suggestion)
    return (
      <Screen back title="Suggestion">
        <Done>All taken care of</Done>
      </Screen>
    )
  const { action, reason, people } = suggestion
  const ids = people.map(({ id }) => id)
  const open = (pathname: '/route' | '/meet') => {
    settle.mutate({ ids })
    router.push({ pathname, params: { people: people.map(({ personId }) => personId).join() } })
  }

  return (
    <Screen back title={action === 'look' ? 'People' : 'Suggestion'} width={640}>
      {!!reason && (
        <Panel pad>
          <T>{reason}</T>
        </Panel>
      )}
      <List
        items={people}
        render={(person, first) => (
          <PersonItem
            key={person.id}
            person={{ name: person.name }}
            first={first}
            sub={person.address ?? 'No address yet'}
            onPress={() => router.push(`/person/${person.personId}`)}
          />
        )}
      />
      <Problem error={settle.error ?? assign.error} />
      <Row wrap>
        {action === 'visit' && (
          <Button
            kind="main"
            title="Ask someone to visit"
            style={{ flexGrow: 1 }}
            disabled={assign.isPending}
            onPress={() => setAsking(true)}
          />
        )}
        {action === 'route' && (
          <Button kind="main" title="Plan the route" style={{ flexGrow: 1 }} onPress={() => open('/route')} />
        )}
        {action === 'meet' && (
          <Button kind="main" title="Find a meeting place" style={{ flexGrow: 1 }} onPress={() => open('/meet')} />
        )}
        {action !== 'look' && <Button title="Dismiss" onPress={() => settle.mutate({ ids })} />}
      </Row>
      <Sheet
        title={people.length === 1 ? `Who can visit ${nameOf(people[0]!.name)}?` : 'Who can visit them?'}
        open={asking}
        onClose={() => setAsking(false)}
      >
        <Options
          options={staff
            .filter(({ roles }) => roles.some((role) => ['pastor', 'admin', 'visitation'].includes(role)))
            .map(({ id, name }) => ({ value: id, name }))}
          onPick={(userId) => {
            setAsking(false)
            assign.mutate(userId)
          }}
        />
      </Sheet>
    </Screen>
  )
}
