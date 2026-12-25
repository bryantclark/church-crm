import type { Status } from '@church-cards/server/actions'
import { router } from 'expo-router'
import { Check, Lock, Pencil } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { useAction, useChange } from '../lib/api'
import { day, dayTime, nameOf, plural, splitAddress, statusNames } from '../lib/format'
import { useMe } from '../lib/roles'
import {
  Avatar,
  Button,
  Field,
  Grow,
  IconButton,
  Item,
  Link,
  NumberTile,
  Panel,
  Problem,
  Row,
  Select,
  Stack,
  StatusTag,
  T,
  Toggle,
  color,
} from '../ui'
import { AddressField } from './AddressField'
import { AnswerInput, AnswerText } from './answers'

export function PersonCard({
  id,
  startEditing = false,
  onDeleted,
}: {
  id: string
  startEditing?: boolean
  onDeleted?: () => void
}) {
  const { lead, pastor, has } = useMe()
  const { data: person, error } = useAction('getPerson', { id })
  const [editing, setEditing] = useState(startEditing)
  const [moving, setMoving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [askingConsent, setAskingConsent] = useState(false)
  const save = useChange('savePerson')
  const remove = useChange('deletePerson', () => (onDeleted ? onDeleted() : router.back()))
  if (!person) return <Problem error={error} />

  const [home] = person.houses
  const answers = person.answers.filter(({ value }) => editing || value !== null)
  const came = person.weeks.filter(Boolean).length
  const edit = (changes: Omit<Parameters<typeof save.mutate>[0], 'id'>) => save.mutate({ id, ...changes })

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
              onPress={() => {
                setEditing(!editing)
                setMoving(false)
                setDeleting(false)
              }}
            />
          )}
        </Row>
        {editing && (
          <Stack style={{ paddingHorizontal: 20, paddingBottom: 20 }}>
            {person.status === 'contact' && !person.name ? (
              <Toggle
                title="They agreed we can keep their name"
                on={!!person.consentAt}
                onChange={(consent) => edit({ consent })}
              />
            ) : null}
            {(person.status !== 'contact' || person.consentAt || person.name) && (
              <Field
                title="Name, or leave blank"
                value={person.name ?? ''}
                onSave={(name) => edit({ name })}
                autoCapitalize="words"
                autoFocus={!person.name}
              />
            )}
            <Select
              title="Status"
              value={person.status}
              onChange={(status) => {
                const ask = status === 'contact' && !!person.name && !person.consentAt
                setAskingConsent(ask)
                if (!ask) edit({ status })
              }}
              options={(Object.keys(statusNames) as Status[]).map((value) => ({ value, name: statusNames[value] }))}
            />
            {askingConsent && (
              <>
                <T>A contact is someone met through outreach. Did they agree we can keep their name?</T>
                <Row>
                  <Button
                    kind="main"
                    title="They agreed"
                    onPress={() => {
                      edit({ status: 'contact', consent: true })
                      setAskingConsent(false)
                    }}
                  />
                  <Button
                    title="Leave it off"
                    onPress={() => {
                      edit({ status: 'contact', name: null })
                      setAskingConsent(false)
                    }}
                  />
                </Row>
              </>
            )}
          </Stack>
        )}
        <View style={{ paddingHorizontal: 20, paddingBottom: 20 }}>
          <Row gap={5} aria-hidden style={{ marginBottom: 8 }}>
            {person.weeks.map((here, week) => (
              <View
                key={week}
                style={{
                  flex: 1,
                  height: 22,
                  borderRadius: 6,
                  backgroundColor: here ? '#2f70d6' : 'rgba(18, 64, 127, .09)',
                }}
              />
            ))}
          </Row>
          <T as="small">
            {person.status === 'contact' && !came
              ? 'Contacts are removed after a year without activity'
              : `Here ${came} of the last 13 weeks`}
          </T>
        </View>
      </Panel>
      <Problem error={save.error} />

      <Panel>
        {home && !moving && (
          <Item first next onPress={() => router.push(`/house/${home.id}`)}>
            <NumberTile>{splitAddress(home.address).number}</NumberTile>
            <Grow>
              <T as="name">{splitAddress(home.address).street}</T>
              <T as="small">
                {home.city}
                {home.hidden && ', hidden from maps'}
              </T>
            </Grow>
          </Item>
        )}
        {editing && (
          <Item first={!home || moving}>
            <Grow>
              {moving ? (
                <AddressField
                  onCancel={() => setMoving(false)}
                  onPick={(address) => {
                    edit({ address })
                    setMoving(false)
                  }}
                />
              ) : (
                <Row>
                  <Link
                    title={home ? 'Change address' : 'Add an address'}
                    onPress={() => setMoving(true)}
                    style={{ flex: 1 }}
                  />
                  {home && <Link title="Remove" tone={color.danger} onPress={() => edit({ address: null })} />}
                </Row>
              )}
            </Grow>
          </Item>
        )}
        {answers.map((answer, index) => (
          <Item key={answer.id} first={!index && !home && !editing}>
            <Grow>
              {editing ? (
                <AnswerInput
                  question={answer}
                  value={answer.value}
                  onChange={(value) => edit({ answers: { [answer.id]: value as string } })}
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
      {editing &&
        (deleting ? (
          <Panel pad>
            <T>This removes the card, its notes and its attendance for good.</T>
            <Row>
              <Button kind="stop" title="Delete card" style={{ flex: 1 }} onPress={() => remove.mutate({ id })} />
              <Button title="Cancel" onPress={() => setDeleting(false)} />
            </Row>
          </Panel>
        ) : (
          <Button kind="danger" title="Delete card" onPress={() => setDeleting(true)} />
        ))}
    </Stack>
  )
}

function Assign({
  personId,
  assignments,
}: {
  personId: string
  assignments: { id: string; userId: string; name: string; startsAt: string | null }[]
}) {
  const { data: staff = [] } = useAction('listStaff')
  const assign = useChange('assignVisit')
  const cancel = useChange('cancelVisit')
  const visitors = staff.filter(
    ({ id, roles }) =>
      !assignments.some(({ userId }) => userId === id) &&
      roles.some((role) => role !== 'attendance' && role !== 'outreach'),
  )
  return (
    <Panel pad>
      {assignments.map(({ id, name, startsAt }) => (
        <Row key={id}>
          <Grow>
            <T weight={600}>{name} is visiting</T>
            {startsAt && <T as="small">{dayTime(startsAt)}</T>}
          </Grow>
          <Link title="Cancel" onPress={() => cancel.mutate({ id })} />
        </Row>
      ))}
      <Select
        title={assignments.length ? 'Also ask' : 'Ask someone to visit'}
        value={null as string | null}
        placeholder="Choose someone"
        options={visitors.map(({ id, name }) => ({ value: id, name }))}
        onChange={(userId) => userId && assign.mutate({ personId, userId })}
      />
      <Problem error={assign.error ?? cancel.error} />
    </Panel>
  )
}

function Notes({
  personId,
  notes,
  readable,
}: {
  personId: string
  readable: boolean
  notes: { id: string; body: string; author: string | null; createdAt: string }[]
}) {
  const [draft, setDraft] = useState('')
  const add = useChange('addNote', () => setDraft(''))
  return (
    <Panel pad>
      <Row style={{ alignItems: 'flex-start' }}>
        <Grow>
          <T as="h2">{readable ? "Pastor's notes" : 'Note for the pastor'}</T>
          <T as="small">
            {readable
              ? plural(notes.length, 'note') + '. Only the pastor can read these'
              : "Only the pastor can read it. You won't see it again"}
          </T>
        </Grow>
        <Lock size={20} color={color.blue} />
      </Row>
      {notes.map(({ id, body, author, createdAt }) => (
        <View key={id}>
          <T as="small">
            {day(createdAt)}
            {author && `, ${author}`}
          </T>
          <T>{body}</T>
        </View>
      ))}
      <Field title="New note" multiline value={draft} onChangeText={setDraft} />
      <Button
        title="Save note"
        disabled={!draft.trim() || add.isPending}
        onPress={() => add.mutate({ personId, body: draft })}
      />
      <Problem error={add.error} />
    </Panel>
  )
}
