import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { AnswerInput, AnswerText } from '../../cards/answers'
import { useAction, useChange } from '../../lib/api'
import { day, resultNames, shortDay, splitAddress } from '../../lib/format'
import { useMe } from '../../lib/roles'
import {
  Button,
  Grow,
  Item,
  Link,
  List,
  NumberTile,
  Panel,
  PersonItem,
  Problem,
  Row,
  Screen,
  Stack,
  Sun,
  T,
  color,
} from '../../ui'

export default function House() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { lead } = useMe()
  const { data: house, error } = useAction('getHouse', { id })
  const [asking, setAsking] = useState(false)
  const update = useChange('updateHouse', () => setAsking(false))
  if (!house)
    return (
      <Screen back>
        <Problem error={error} />
      </Screen>
    )
  const answers = house.answers.filter(({ value }) => lead || value !== null)
  const { number, street } = splitAddress(house.address)

  return (
    <Screen back width={860}>
      <Panel pad>
        <Row gap={18}>
          <NumberTile size={78}>{number}</NumberTile>
          <Grow>
            <T as="h2" size={25}>
              {street}
              {house.unit && ` ${house.unit}`}
            </T>
            <T as="small">
              {house.city}, {house.state} {house.zip}
            </T>
          </Grow>
        </Row>
      </Panel>
      {house.doNotVisitAt && (
        <Panel pad style={{ gap: 6 }}>
          <Row>
            <Sun />
            <Grow>
              <T weight={600}>Do not visit, since {day(house.doNotVisitAt)}</T>
            </Grow>
          </Row>
          <T as="small">Volunteers see this and walk past.</T>
          {lead && <Link title="Allow visits again" onPress={() => update.mutate({ id, doNotVisit: false })} />}
        </Panel>
      )}
      <Problem error={update.error} />
      <Row wrap gap={18} style={{ alignItems: 'flex-start' }}>
        <Stack style={{ flexGrow: 1, flexBasis: 320 }}>
          <T as="h3">Who lives here</T>
          <List
            items={house.people}
            empty="No one on record"
            render={(person, first) => (
              <PersonItem
                key={person.id}
                person={person}
                first={first}
                onPress={() => router.push(`/person/${person.id}`)}
              />
            )}
          />
          {answers.length > 0 && (
            <List
              items={answers}
              render={(answer, first) => (
                <Item key={answer.id} first={first}>
                  <Grow>
                    {lead ? (
                      <AnswerInput
                        question={answer}
                        value={answer.value}
                        onChange={(value) => update.mutate({ id, answers: { [answer.id]: value as string } })}
                      />
                    ) : (
                      <AnswerText answer={answer} />
                    )}
                  </Grow>
                </Item>
              )}
            />
          )}
        </Stack>
        <Stack style={{ flexGrow: 1, flexBasis: 320 }}>
          <T as="h3">Visits</T>
          <List
            items={house.visits}
            empty="No visits yet"
            render={(visit, first) => (
              <Item key={visit.id} first={first}>
                <Grow>
                  <T weight={600}>{visit.result ? resultNames[visit.result] : 'Visited, no result'}</T>
                  {visit.outing && <T as="small">{visit.outing}</T>}
                </Grow>
                <T as="small">{shortDay(visit.visitedAt)}</T>
              </Item>
            )}
          />
          {lead &&
            !house.doNotVisitAt &&
            (asking ? (
              <Panel pad>
                <T>Everyone will skip this house. Contact details kept here are deleted after 7 days.</T>
                <Row>
                  <Button
                    kind="stop"
                    title="Do not visit"
                    style={{ flex: 1 }}
                    onPress={() => update.mutate({ id, doNotVisit: true })}
                  />
                  <Button title="Cancel" onPress={() => setAsking(false)} />
                </Row>
              </Panel>
            ) : (
              <Button
                kind="danger"
                title="Mark do not visit"
                onPress={() => setAsking(true)}
                style={{ backgroundColor: color.paper }}
              />
            ))}
        </Stack>
      </Row>
    </Screen>
  )
}
