import { router } from 'expo-router'
import { Check, Pencil } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { useAction, useChange, type Output } from '../lib/api'
import { day, nameOf } from '../lib/format'
import { useMe } from '../lib/roles'
import { Avatar, Confirm, Grow, IconButton, Item, Panel, Problem, Row, Stack, StatusTag, T, Toggle, color } from '../ui'
import { AnswerInput, AnswerText } from './answers'
import { Assign } from './Assign'
import { EditPerson, type PersonChanges } from './EditPerson'
import { Home } from './Home'
import { Notes } from './Notes'

type PersonCardProps = { id: string; startEditing?: boolean; onDeleted?: () => void }

export function PersonCard({ id, startEditing = false, onDeleted = router.back }: PersonCardProps) {
  const { lead, pastor, has } = useMe()
  const { data: person, error } = useAction('getPerson', { id })
  const [editing, setEditing] = useState(startEditing)
  const save = useChange('savePerson')
  const remove = useChange('deletePerson', onDeleted)
  if (!person) return <Problem error={error} />

  const [home] = person.houses
  const edit = (changes: PersonChanges) => save.mutate({ id, ...changes })

  return (
    <Stack>
      <Panel>
        <Row gap={16} style={{ padding: 20, alignItems: 'flex-start' }}>
          <Avatar name={person.name} size={68} />
          <Grow style={{ gap: 6, paddingTop: 4 }}>
            <T as="h2" size={25}>
              {nameOf(person.name)}
            </T>
            <Row gap={10} wrap>
              <StatusTag status={person.status} />
              {person.lastAttended && <T as="small">Last here {day(person.lastAttended)}</T>}
            </Row>
          </Grow>
          {lead && (
            <IconButton
              icon={editing ? Check : Pencil}
              label={editing ? 'Done editing' : 'Edit card'}
              tone={color.deep}
              style={{ backgroundColor: color.tint }}
              onPress={() => setEditing(!editing)}
            />
          )}
        </Row>
        {editing && <EditPerson person={person} onChange={edit} />}
        <Weeks person={person} />
      </Panel>
      <Problem error={save.error ?? remove.error} />

      <Panel>
        <Home home={home} editing={editing} onChange={edit} />
        {person.answers
          .filter(({ value }) => editing || value !== null)
          .map((answer, index) => (
            <Item key={answer.id} first={!index && !home && !editing}>
              <Grow>
                {editing ? (
                  <AnswerInput
                    question={answer}
                    value={answer.value}
                    onChange={(value) => edit({ answers: { [answer.id]: value } })}
                  />
                ) : (
                  <AnswerText answer={answer} />
                )}
              </Grow>
            </Item>
          ))}
        {lead && home && (
          <Item>
            <Toggle
              title="Show address on maps"
              about="Off keeps it from maps, routes and volunteers"
              on={!home.hidden}
              onChange={(shown) => edit({ addressHidden: !shown })}
              style={{ flex: 1 }}
            />
          </Item>
        )}
        {editing && (
          <Item>
            <Toggle
              title="Let assistants consider them"
              about="Assistants never see the name either way"
              on={!person.hideFromAi}
              onChange={(on) => edit({ hideFromAi: !on })}
              style={{ flex: 1 }}
            />
          </Item>
        )}
      </Panel>

      {lead && <Assign personId={id} assignments={person.assignments} />}
      {has('pastor', 'visitation') && <Notes personId={id} notes={person.notes} readable={pastor} />}
      {editing && (
        <Confirm
          title="Delete card"
          about="This removes the card, its notes and its attendance for good."
          onConfirm={() => remove.mutate({ id })}
        />
      )}
    </Stack>
  )
}

/** One bar for each of the last 13 weeks. */
function Weeks({ person: { weeks, status } }: { person: Output<'getPerson'> }) {
  const came = weeks.filter(Boolean).length
  return (
    <View style={{ paddingHorizontal: 20, paddingBottom: 20 }}>
      <Row gap={5} aria-hidden style={{ marginBottom: 8 }}>
        {weeks.map((here, week) => (
          <View
            // oxlint-disable-next-line react/no-array-index-key -- A week is its place in the row.
            key={week}
            style={{
              flex: 1,
              height: 22,
              borderRadius: 6,
              backgroundColor: here ? color.mark : 'rgba(18, 64, 127, .09)',
            }}
          />
        ))}
      </Row>
      <T as="small">
        {status === 'contact' && !came
          ? 'Contacts are removed after a while without activity'
          : `Here ${came} of the last 13 weeks`}
      </T>
    </View>
  )
}
