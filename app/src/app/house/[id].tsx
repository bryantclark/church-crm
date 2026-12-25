import { router, useLocalSearchParams } from 'expo-router'
import { AnswerInput, AnswerText } from '../../cards/answers'
import { useAction, useChange } from '../../lib/api'
import { day, resultNames, shortDay } from '../../lib/format'
import { splitAddress } from '../../lib/place'
import { useMe } from '../../lib/roles'
import {
  Confirm,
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
} from '../../ui'

export default function House() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { lead } = useMe()
  const { data: house, error } = useAction('getHouse', { id })
  const update = useChange('updateHouse')
  if (!house) {
    return (
      <Screen back>
        <Problem error={error} />
      </Screen>
    )
  }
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
        <Stack style={{ flexGrow: 1, flexBasis: 320, maxWidth: '100%' }}>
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
                        onChange={(value) => update.mutate({ id, answers: { [answer.id]: value } })}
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
        <Stack style={{ flexGrow: 1, flexBasis: 320, maxWidth: '100%' }}>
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
          {lead && !house.doNotVisitAt && (
            <Confirm
              title="Mark do not visit"
              action="Do not visit"
              about="Everyone will skip this house. Contact details kept here are deleted after 7 days."
              onConfirm={() => update.mutate({ id, doNotVisit: true })}
            />
          )}
        </Stack>
      </Row>
    </Screen>
  )
}
