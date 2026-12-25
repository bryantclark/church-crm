import type { Status } from '@church-cards/server/actions'
import { Redirect, router } from 'expo-router'
import { Plus } from 'lucide-react-native'
import { useState } from 'react'
import { FlatList, ScrollView, View } from 'react-native'
import { PersonCard } from '../cards/PersonCard'
import { useAction, useChange, type Output } from '../lib/api'
import { keysOf, matches, statusNames } from '../lib/format'
import { pages, useMe } from '../lib/roles'
import {
  Backdrop,
  Button,
  Chip,
  Header,
  Loading,
  Panel,
  PersonItem,
  Problem,
  Row,
  SearchBox,
  T,
  color,
  panelStyle,
  useDock,
  useWide,
} from '../ui'

type Person = Output<'listPeople'>[number]

/** The first page. Someone who cannot see people, such as a volunteer, goes to the first page they can. */
export default function Start() {
  const { allowed } = useMe()
  const [first] = allowed
  return allowed.includes('people') || !first ? <People /> : <Redirect href={pages[first].path} />
}

function People() {
  const { lead } = useMe()
  const wide = useWide()
  const dock = useDock()
  const [text, setText] = useState('')
  const [status, setStatus] = useState<Status>()
  const [open, setOpen] = useState<{ id: string; editing: boolean }>()
  const { data: people = [], isPending, error } = useAction('listPeople')
  const show = (id: string, editing: boolean) => {
    if (wide) setOpen({ id, editing })
    else router.push(editing ? `/person/${id}?edit=1` : `/person/${id}`)
  }
  const create = useChange('savePerson', ({ id }) => show(id, true))

  const found = people.filter(
    (person) => (!status || person.status === status) && matches(text, person.name, person.address),
  )
  const margin = wide ? 24 : 16
  const newCard = lead && (
    <Button
      kind="main"
      title={wide ? 'New card' : ''}
      aria-label="New card"
      icon={Plus}
      disabled={create.isPending}
      style={!wide && { width: 50, height: 50, paddingHorizontal: 0, gap: 0 }}
      onPress={() => create.mutate({})}
    />
  )

  return (
    <Backdrop>
      <Row style={{ flex: 1, alignItems: 'stretch', gap: 0 }}>
        <FlatList
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingBottom: dock + 16 }}
          keyboardShouldPersistTaps="handled"
          data={found}
          keyExtractor={({ id }) => id}
          initialNumToRender={20}
          ListHeaderComponent={
            <>
              <Header title="People" action={wide && newCard} />
              <View style={{ paddingHorizontal: margin, gap: 14, paddingBottom: 14 }}>
                <Row gap={10}>
                  <SearchBox label="Name or address" value={text} onChangeText={setText} />
                  {!wide && newCard}
                </Row>
                <StatusFilter people={isPending ? undefined : people} status={status} onChange={setStatus} />
                {!lead && <T as="small">Only the people assigned to you</T>}
                <Problem error={error ?? create.error} />
              </View>
            </>
          }
          ListEmptyComponent={
            isPending ? (
              <Loading />
            ) : (
              <Panel pad style={{ marginHorizontal: margin }}>
                <Empty searching={people.length > 0} />
              </Panel>
            )
          }
          renderItem={({ item, index }) => (
            <View
              style={[
                { marginHorizontal: margin, backgroundColor: panelStyle.backgroundColor, overflow: 'hidden' },
                index === 0 && { borderTopLeftRadius: 24, borderTopRightRadius: 24 },
                index === found.length - 1 && { borderBottomLeftRadius: 24, borderBottomRightRadius: 24 },
              ]}
            >
              <PersonRow
                person={item}
                first={index === 0}
                selected={wide && item.id === open?.id}
                onPress={() => show(item.id, false)}
              />
            </View>
          )}
        />
        {wide && (
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingTop: 28, paddingRight: 24, paddingBottom: 32 }}
          >
            {open ? (
              <PersonCard
                key={`${open.id} ${open.editing}`}
                id={open.id}
                startEditing={open.editing}
                onDeleted={() => setOpen(undefined)}
              />
            ) : (
              <Panel pad>
                <T tone={color.soft}>Choose someone to see their card.</T>
              </Panel>
            )}
          </ScrollView>
        )}
      </Row>
    </Backdrop>
  )
}

type StatusFilterProps = { people?: Person[]; status?: Status; onChange: (status?: Status) => void }

const StatusFilter = ({ people, status, onChange }: StatusFilterProps) => (
  <ScrollView
    horizontal
    showsHorizontalScrollIndicator={false}
    style={{ marginHorizontal: -16 }}
    contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}
  >
    <Chip title="Everyone" count={people?.length} on={!status} onPress={() => onChange()} />
    {keysOf(statusNames).map((one) => (
      <Chip
        key={one}
        title={`${statusNames[one]}s`}
        count={people?.filter((person) => person.status === one).length}
        on={status === one}
        onPress={() => onChange(one)}
      />
    ))}
  </ScrollView>
)

function Empty({ searching }: { searching: boolean }) {
  const { lead } = useMe()
  if (searching) return <T>No cards match. Try part of a name or a street.</T>
  return (
    <T>
      {lead ? 'No cards yet. Add one, or import a spreadsheet from Settings.' : 'No one is assigned to you right now.'}
    </T>
  )
}

type PersonRowProps = { person: Person; first: boolean; selected: boolean; onPress: () => void }

function PersonRow({ person, first, selected, onPress }: PersonRowProps) {
  const { weeksAway } = person
  return (
    <PersonItem
      person={person}
      first={first}
      sub={person.address ?? 'No address yet'}
      away={weeksAway !== null ? `${weeksAway} weeks away` : undefined}
      onPress={onPress}
      style={selected && { backgroundColor: color.tint }}
    />
  )
}
