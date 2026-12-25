import { useMutation } from '@tanstack/react-query'
import { router } from 'expo-router'
import { Check, CircleCheckBig, Plus } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { ApiError, call, queries, useAction, useChange, type Output } from '../lib/api'
import { matches, nameOf, plural, shortDay, time } from '../lib/format'
import { useMe } from '../lib/roles'
import { uuid } from '../lib/uuid'
import {
  Button,
  DateField,
  Field,
  Grow,
  Panel,
  Problem,
  Row,
  Screen,
  SearchBox,
  Select,
  Stack,
  T,
  Tap,
  color,
  useWide,
} from '../ui'

type Person = Output<'getRoster'>[number]

export default function Attendance() {
  const { lead } = useMe()
  const { data: gatherings, isPending, error } = useAction('listGatherings')
  const [chosen, setChosen] = useState<string>()
  const [adding, setAdding] = useState(false)
  const gathering = gatherings?.find(({ id }) => id === chosen) ?? gatherings?.[0]
  if (isPending || error) {
    return (
      <Screen title="Attendance">
        <Problem error={error} />
      </Screen>
    )
  }
  if (adding || (!gathering && lead)) {
    return (
      <Screen title="Attendance" width={560}>
        <NewGathering
          usual={gatherings[0]?.name}
          onDone={(id) => {
            setChosen(id)
            setAdding(false)
          }}
          onCancel={gathering && (() => setAdding(false))}
        />
      </Screen>
    )
  }
  if (!gathering) {
    return (
      <Screen title="Attendance">
        <Panel pad>
          <T>Nothing to mark today. Your pastor or an admin adds each gathering.</T>
        </Panel>
      </Screen>
    )
  }
  return (
    <Roster
      key={gathering.id}
      gathering={gathering}
      picker={
        <Row style={{ alignItems: 'flex-end' }}>
          <Grow>
            <Select
              title="Gathering"
              value={gathering.id}
              onChange={setChosen}
              options={gatherings.map(({ id, name, startsAt }) => ({
                value: id,
                name: `${name}, ${shortDay(startsAt)}`,
                about: time(startsAt),
              }))}
            />
          </Grow>
          {lead && <Button title="New" icon={Plus} onPress={() => setAdding(true)} />}
        </Row>
      }
    />
  )
}

function NewGathering({
  usual = 'Sunday morning',
  onDone,
  onCancel,
}: {
  usual?: string
  onDone: (id: string) => void
  onCancel?: () => void
}) {
  const [name, setName] = useState(usual)
  const [startsAt, setStartsAt] = useState(() => new Date(new Date().setMinutes(0, 0, 0)))
  const save = useChange('saveGathering', ({ id }) => onDone(id))
  return (
    <Panel pad>
      <Field title="Name" value={name} onChangeText={setName} />
      <Row>
        <DateField title="Date" mode="date" value={startsAt} onChange={setStartsAt} />
        <DateField title="Time" mode="time" value={startsAt} onChange={setStartsAt} />
      </Row>
      <T as="small">Use the same name each week, so regulars show up first.</T>
      <Row>
        <Button
          kind="main"
          title="Take attendance"
          style={{ flex: 1 }}
          disabled={!name.trim() || save.isPending}
          onPress={() => save.mutate({ name, startsAt: startsAt.toISOString() })}
        />
        {onCancel && <Button title="Cancel" onPress={onCancel} />}
      </Row>
      <Problem error={save.error} />
    </Panel>
  )
}

function Roster({ gathering, picker }: { gathering: Output<'listGatherings'>[number]; picker: React.ReactNode }) {
  const wide = useWide()
  const [text, setText] = useState('')
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [finished, setFinished] = useState(false)
  const gatheringId = gathering.id
  const key = ['getRoster', { gatheringId }]
  const { data: people = [], error } = useAction('getRoster', { gatheringId })
  const [offline, setOffline] = useState(false)
  // Marks show at once. Without a signal they keep trying until they are saved.
  const mark = useMutation({
    mutationFn: ({ id: personId, present }: Person) => call('markAttendance', { gatheringId, personId, present }),
    networkMode: 'always',
    retry: (_, reason) => {
      const noSignal = !(reason instanceof ApiError)
      setOffline(noSignal)
      return noSignal
    },
    retryDelay: 3000,
    onSuccess: () => setOffline(false),
    scope: { id: 'attendance' },
    onMutate: async (person) => {
      await queries.cancelQueries({ queryKey: key })
      queries.setQueryData<Person[]>(key, (all) => all?.map((row) => (row.id === person.id ? person : row)))
    },
    onSettled: () => {
      if (queries.isMutating() === 1) void queries.invalidateQueries()
    },
  })
  const add = useChange('addVisitor', () => {
    setAdding(false)
    setName('')
    setText('')
  })

  const found = people.filter((person) => matches(text, nameOf(person.name)))
  const onPress = (person: Person) => mark.mutate({ ...person, present: !person.present })

  if (finished) return <Summary people={people} offline={offline} onBack={() => setFinished(false)} />
  return (
    <Screen title="Attendance" footer={<Button kind="main" big title="Done" onPress={() => setFinished(true)} />}>
      <Panel pad>
        <Row>
          <Grow>{picker}</Grow>
        </Row>
        <Row style={{ alignItems: 'baseline' }} gap={8}>
          <T weight={700} size={40} tone={color.blue} aria-live="polite">
            {people.filter(({ present }) => present).length}
          </T>
          <T as="small">here</T>
          {offline && <T as="small">No signal. Marks will save when it returns.</T>}
        </Row>
      </Panel>
      <Row>
        <SearchBox label="Find a name" value={text} onChangeText={setText} style={wide && { maxWidth: 380 }} />
      </Row>
      <Problem error={error ?? mark.error ?? add.error} />
      <Tiles title="Usually here" people={found.filter(({ usual }) => usual)} onPress={onPress} />
      <Tiles title="Everyone else" people={found.filter(({ usual }) => !usual)} onPress={onPress} />
      {!found.length && !!text && <T>No one by that name yet.</T>}
      {adding ? (
        <Panel pad>
          <Field title="Visitor's name" value={name} onChangeText={setName} autoCapitalize="words" autoFocus />
          <Row>
            <Button
              kind="main"
              title="Add and mark here"
              style={{ flex: 1 }}
              disabled={!name.trim() || add.isPending}
              onPress={() => add.mutate({ gatheringId, personId: uuid(), name })}
            />
            <Button title="Cancel" onPress={() => setAdding(false)} />
          </Row>
        </Panel>
      ) : (
        <Button
          title="Add someone new"
          icon={Plus}
          onPress={() => {
            setName(text)
            setAdding(true)
          }}
          style={wide && { alignSelf: 'flex-start' }}
        />
      )}
    </Screen>
  )
}

type SummaryProps = { people: Person[]; offline: boolean; onBack: () => void }

function Summary({ people, offline, onBack }: SummaryProps) {
  const { lead } = useMe()
  const here = people.filter(({ present }) => present).length
  const missing = people.filter(({ usual, present }) => usual && !present)
  return (
    <Screen title="Attendance" width={720}>
      <Panel pad>
        <CircleCheckBig size={32} color={color.blue} />
        <T as="h2">{plural(here, 'person', 'people')} here</T>
        {missing.length > 0 && (
          <>
            <T>
              {plural(missing.length, 'person who usually comes wasn’t', 'people who usually come weren’t')} marked.
            </T>
            <T tone={color.soft}>{missing.map((person) => nameOf(person.name)).join(', ')}</T>
          </>
        )}
        {offline && <T tone={color.soft}>No signal. Keep the app open and it will finish saving by itself.</T>}
        {lead && <Button kind="main" title="See who needs a follow up" onPress={() => router.push('/followup')} />}
        <Button title="Mark someone else" onPress={onBack} />
      </Panel>
    </Screen>
  )
}

type TilesProps = { title: string; people: Person[]; onPress: (person: Person) => void }

const Tiles = ({ title, people, onPress }: TilesProps) =>
  people.length > 0 && (
    <Stack gap={10}>
      <T as="h3">{title}</T>
      <Row wrap gap={10}>
        {people.map((person) => (
          <Tile key={person.id} person={person} onPress={() => onPress(person)} />
        ))}
        {/* Empty tiles keep the last row the same width as the others. */}
        {Array.from({ length: 6 }, (_, index) => (
          <View key={index} style={{ flexGrow: 1, flexBasis: 160, maxWidth: 260 }} />
        ))}
      </Row>
    </Stack>
  )

const Tile = ({ person: { name, present }, onPress }: { person: Person; onPress: () => void }) => (
  <Tap
    role="checkbox"
    aria-checked={present}
    aria-label={nameOf(name)}
    onPress={onPress}
    style={{
      flexGrow: 1,
      flexBasis: 160,
      maxWidth: 260,
      minHeight: 60,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 19,
      backgroundColor: present ? color.deep : color.paper,
      boxShadow: '0 1px 3px rgba(18, 64, 127, .08)',
    }}
  >
    <View
      style={{
        width: 24,
        height: 24,
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: present ? '#7fb0f5' : '#a9bad0',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {present && <Check size={15} color={color.white} />}
    </View>
    <Grow>
      <T weight={500} tone={present ? color.white : color.ink} style={{ lineHeight: 19 }}>
        {nameOf(name)}
      </T>
    </Grow>
  </Tap>
)
