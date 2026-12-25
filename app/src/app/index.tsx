import type { Status } from '@church-cards/server/actions'
import { Redirect, router } from 'expo-router'
import { Plus } from 'lucide-react-native'
import { useState } from 'react'
import { FlatList, ScrollView, View } from 'react-native'
import { PersonCard } from '../cards/PersonCard'
import { useAction, useChange } from '../lib/api'
import { matches, statusNames } from '../lib/format'
import { pages, useMe } from '../lib/roles'
import {
  Backdrop,
  Button,
  Chip,
  Header,
  PersonItem,
  Panel,
  Problem,
  Row,
  SearchBox,
  T,
  color,
  styles,
  useDock,
  useWide,
} from '../ui'

export default function People() {
  const { allowed, lead } = useMe()
  const wide = useWide()
  const dock = useDock()
  const [text, setText] = useState('')
  const [filter, setFilter] = useState<Status>()
  const [open, setOpen] = useState<{ id: string; editing?: boolean }>()
  const { data: church } = useAction('getChurch')
  const { data: people = [], isPending, error } = useAction('listPeople', allowed.includes('people') ? undefined : null)
  const show = (id: string, editing = false) =>
    wide ? setOpen({ id, editing }) : router.push(editing ? `/person/${id}?edit=1` : `/person/${id}`)
  const create = useChange('savePerson', ({ id }) => show(id, true))

  const first = allowed[0]
  if (!allowed.includes('people') && first) return <Redirect href={pages[first].path} />

  const found = people.filter(
    (person) => (!filter || person.status === filter) && matches(text, person.name, person.address),
  )
  const current = open?.id ?? (wide ? found[0]?.id : undefined)
  const statuses = Object.keys(statusNames) as Status[]
  const newCard = (compact: boolean) =>
    lead && (
      <Button
        kind="main"
        title={compact ? '' : 'New card'}
        aria-label="New card"
        icon={Plus}
        disabled={create.isPending}
        style={compact && { width: 50, height: 50, paddingHorizontal: 0, gap: 0 }}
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
              <Header title="People" action={wide && newCard(false)} />
              <View style={{ paddingHorizontal: wide ? 24 : 16, gap: 14, paddingBottom: 14 }}>
                <Row gap={10}>
                  <SearchBox label="Name or address" value={text} onChangeText={setText} />
                  {!wide && newCard(true)}
                </Row>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={{ marginHorizontal: -16 }}
                  contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}
                >
                  <Chip title="Everyone" count={people.length} on={!filter} onPress={() => setFilter(undefined)} />
                  {statuses.map((status) => (
                    <Chip
                      key={status}
                      title={`${statusNames[status]}s`}
                      count={people.filter((person) => person.status === status).length}
                      on={filter === status}
                      onPress={() => setFilter(status)}
                    />
                  ))}
                </ScrollView>
                {!lead && <T as="small">Only the people assigned to you</T>}
                <Problem error={error ?? create.error} />
              </View>
            </>
          }
          ListEmptyComponent={
            isPending ? undefined : (
              <Panel pad style={{ marginHorizontal: wide ? 24 : 16 }}>
                <T>
                  {people.length
                    ? 'No cards match. Try part of a name or a street.'
                    : lead
                      ? 'No cards yet. Add one, or import a spreadsheet from Settings.'
                      : 'No one is assigned to you right now.'}
                </T>
              </Panel>
            )
          }
          renderItem={({ item, index }) => (
            <View
              style={[
                { marginHorizontal: wide ? 24 : 16, backgroundColor: styles.panel.backgroundColor, overflow: 'hidden' },
                index === 0 && { borderTopLeftRadius: 24, borderTopRightRadius: 24 },
                index === found.length - 1 && { borderBottomLeftRadius: 24, borderBottomRightRadius: 24 },
              ]}
            >
              <PersonItem
                person={item}
                first={index === 0}
                sub={item.address ?? 'No address yet'}
                onPress={() => show(item.id)}
                away={
                  church && item.weeksAway !== null && item.weeksAway >= church.absenceWeeks
                    ? `${item.weeksAway} weeks away`
                    : undefined
                }
                style={wide && item.id === current && { backgroundColor: color.tint }}
              />
            </View>
          )}
        />
        {wide && current && (
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingTop: 28, paddingRight: 24, paddingBottom: 32 }}
          >
            <PersonCard
              key={current + open?.editing}
              id={current}
              startEditing={open?.editing}
              onDeleted={() => setOpen(undefined)}
            />
          </ScrollView>
        )}
      </Row>
    </Backdrop>
  )
}
