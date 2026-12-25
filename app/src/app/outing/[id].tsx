import type { VisitResult } from '@church-cards/server/actions'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { AnswerInput } from '../../cards/answers'
import { dayTime, plural, resultNames, splitAddress, time } from '../../lib/format'
import { useMe } from '../../lib/roles'
import { follow } from '../../outing/location'
import {
  change,
  discard,
  finish,
  mark,
  openOuting,
  outingState,
  useOuting,
  visitAt,
  type House,
  type Visit,
} from '../../outing/store'
import { nearest, Tracker } from '../../outing/track'
import {
  Backdrop,
  Bar,
  Button,
  Chip,
  Glass,
  Grow,
  Item,
  Link,
  List,
  Notice,
  NumberTile,
  Panel,
  Row,
  Screen,
  Sheet,
  Stack,
  T,
  color,
  useDock,
  useWide,
} from '../../ui'
import type { Point } from '../../ui/map/layers'
import { Map } from '../../ui/map/Map'

const looks = {
  barred: { fill: '#5b6c82', fg: '#ffffff', line: '#5b6c82' },
  visited: { fill: '#2f70d6', fg: '#ffffff', line: '#2f70d6' },
  skip: { fill: '#ccdaea', fg: '#40546d', line: '#ccdaea' },
  open: { fill: '#ffffff', fg: color.ink, line: '#8fb0d8' },
}
const kindOf = (house: House) =>
  house.doNotVisit || visitAt(house.id)?.result === 'do_not_return'
    ? 'barred'
    : visitAt(house.id) || house.visited
      ? 'visited'
      : house.skip
        ? 'skip'
        : 'open'

export default function LiveOuting() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { lead } = useMe()
  const wide = useWide()
  const dock = useDock()
  const { top } = useSafeAreaInsets()
  const { outing, visits, offline, problem } = useOuting()
  const [error, setError] = useState<string>()
  const [me, setMe] = useState<Point>()
  const [picked, setPicked] = useState<string>()
  const [following, setFollowing] = useState(false)
  const walk = useRef<AbortController>(undefined)
  const before = useRef<{ visits: Visit[]; endsAt: string }>(undefined)

  useEffect(() => {
    openOuting(id).catch((reason: Error) => setError(reason.message))
    return () => walk.current?.abort()
  }, [id])

  const current = outing?.id === id ? outing : null
  const running = !!current && Date.parse(current.startsAt) <= Date.now() && Date.parse(current.endsAt) > Date.now()
  const mine = visits.filter((visit) => visit.mine && !visit.removed)
  if (current) before.current = { visits: mine, endsAt: current.endsAt }

  async function start() {
    const tracker = new Tracker<House>()
    const controller = (walk.current = new AbortController())
    setFollowing(true)
    setError(undefined)
    try {
      await follow((sample) => {
        const houses = outingState().outing?.houses
        if (!houses) return pause()
        setMe(sample)
        const house = tracker.add(sample, houses)
        if (house && kindOf(house) === 'open') {
          mark(house)
          setPicked(undefined)
        }
      }, controller.signal)
    } catch (reason) {
      pause()
      setError((reason as Error).message)
    }
  }
  const pause = () => {
    walk.current?.abort()
    setFollowing(false)
  }

  if (!current && before.current)
    return (
      <Finished
        visits={before.current.visits}
        onBack={
          Date.parse(before.current.endsAt) > Date.now()
            ? () => openOuting(id).catch((reason: Error) => setError(reason.message))
            : undefined
        }
      />
    )
  if (!current)
    return (
      <Screen back title="Outing">
        {error && <Notice>{error}</Notice>}
      </Screen>
    )
  const upcoming = Date.parse(current.startsAt) > Date.now()
  if (!current.houses.length)
    return (
      <Screen back title={current.name} width={640}>
        <Panel pad>
          <T>
            {upcoming
              ? `Starts ${dayTime(current.startsAt)}. The houses show up here then.`
              : lead
                ? 'This outing has no houses yet.'
                : 'This outing is over.'}
          </T>
        </Panel>
        {lead && <Button title="Change the outing" onPress={() => router.push(`/plan?id=${id}`)} />}
      </Screen>
    )

  const left = current.houses.filter((house) => kindOf(house) === 'open').length
  const latest = mine[0] && current.houses.find((house) => house.id === mine[0]!.houseId)
  const house =
    current.houses.find((one) => one.id === picked) ?? latest ?? (me && nearest(current.houses, me)[0]?.house)
  const unsent = visits.filter(({ sent }) => !sent).length

  const buttons = (
    <Row gap={8} wrap>
      {running && (
        <Glass style={{ borderRadius: 999 }}>
          <Chip
            title={following ? 'Pause' : 'Start walking'}
            on={!following}
            onPress={following ? pause : start}
            aria-label={following ? 'Pause' : 'Start walking'}
            style={following && { backgroundColor: 'transparent' }}
          />
        </Glass>
      )}
      <Glass style={{ borderRadius: 999 }}>
        <Chip title={`${plural(left, 'house')} left`} style={{ backgroundColor: 'transparent' }} disabled />
      </Glass>
      {lead && (
        <Glass style={{ borderRadius: 999 }}>
          <Chip
            title="Change"
            onPress={() => router.push(`/plan?id=${id}`)}
            style={{ backgroundColor: 'transparent' }}
          />
        </Glass>
      )}
      {running && (
        <Glass style={{ borderRadius: 999 }}>
          <Chip
            title="Finish"
            style={{ backgroundColor: 'transparent' }}
            onPress={() => {
              pause()
              void finish()
            }}
          />
        </Glass>
      )}
    </Row>
  )
  const panel = (
    <Stack gap={10}>
      {(error || problem) && (
        <Glass style={{ borderRadius: 20, padding: 14 }}>
          <Notice>{error ?? problem}</Notice>
          {problem && <Link title={`Discard ${plural(unsent, 'unsent visit')}`} onPress={discard} />}
        </Glass>
      )}
      {offline && (
        <Glass style={{ borderRadius: 20, padding: 14 }}>
          <Notice>
            {unsent
              ? `No signal. ${plural(unsent, 'visit')} saved on this phone.`
              : 'No signal. Visits will be saved on this phone.'}
          </Notice>
        </Glass>
      )}
      <Glass style={{ borderRadius: 30, padding: 20 }}>
        {house ? (
          <HouseVisit key={house.id} house={house} onMoved={setPicked} canMark={running} />
        ) : (
          <T>
            {running
              ? 'Tap Start walking. Houses mark themselves when you stop at the door. You can also tap a house.'
              : `Runs ${dayTime(current.startsAt)} to ${time(current.endsAt)}.`}
          </T>
        )}
        {picked && latest && picked !== latest.id && (
          <Link title="Back to the last house" onPress={() => setPicked(undefined)} />
        )}
      </Glass>
    </Stack>
  )

  return (
    <Backdrop>
      <Map
        label="Outing map. Visited houses are blue."
        style={StyleSheet.absoluteFill}
        onDot={setPicked}
        me={me}
        center={following && me ? me : picked && house ? house : undefined}
        zoom={18}
        padding={wide ? { right: 430 } : { top: top + 70, bottom: dock + 260 }}
        inset={wide ? { right: 410 } : { bottom: dock }}
        dots={current.houses.map((one) => ({
          id: one.id,
          lon: one.lon,
          lat: one.lat,
          ...looks[kindOf(one)],
          size: 13,
          text: splitAddress(one.address).number,
          ring: one.id === house?.id,
        }))}
      />
      <View style={{ position: 'absolute', left: 16, right: 16, top: top + (wide ? 16 : 10) }}>{buttons}</View>
      {wide ? (
        <View style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 424 }}>
          <ScrollView contentContainerStyle={{ gap: 14, padding: 16 }}>
            {panel}
            {mine.length > 0 && (
              <List
                items={mine}
                render={(visit, first) => {
                  const at = current.houses.find((one) => one.id === visit.houseId)
                  return (
                    <Item key={visit.id} first={first} onPress={() => setPicked(visit.houseId)}>
                      <Grow>
                        <T weight={600}>{at?.address}</T>
                        <T as="small">{time(visit.visitedAt)}</T>
                      </Grow>
                      <T as="small">{visit.result ? resultNames[visit.result] : 'No result yet'}</T>
                    </Item>
                  )
                }}
              />
            )}
          </ScrollView>
        </View>
      ) : (
        <View style={{ position: 'absolute', left: 12, right: 12, bottom: dock }}>{panel}</View>
      )}
    </Backdrop>
  )
}

function HouseVisit({
  house,
  onMoved,
  canMark,
}: {
  house: House
  onMoved: (houseId: string) => void
  canMark: boolean
}) {
  const { outing } = useOuting()
  const [mode, setMode] = useState<'choose' | 'move' | 'never' | 'survey'>('choose')
  const found = visitAt(house.id)
  const visit = found?.mine ? found : undefined
  const kind = kindOf(house)
  const { number, street } = splitAddress(house.address)
  const set = (changes: Parameters<typeof change>[1]) => change(visit!.id, changes)
  const questions = outing!.questions
  const extras = outing!.defaults.filter(
    ({ id, value }) => value !== null && !questions.some((question) => question.id === id),
  )
  const answered = questions.filter(({ id }) => visit?.answers[id] != null).length
  const near = nearest(
    outing!.houses.filter((one) => one.id !== house.id && kindOf(one) === 'open'),
    house,
  ).slice(0, 4)

  return (
    <Stack>
      <Row gap={14}>
        <NumberTile size={62}>{number}</NumberTile>
        <Grow>
          <T as="h2">
            {street}
            {house.unit && ` ${house.unit}`}
          </T>
          <T tone={color.soft}>
            {visit?.mine
              ? `Marked visited at ${time(visit.visitedAt)}`
              : {
                  barred: 'Do not visit',
                  visited: 'Visited by another volunteer',
                  skip: 'Skip, already connected',
                  open: 'Not visited yet',
                }[kind]}
          </T>
        </Grow>
      </Row>
      {kind === 'barred' && (
        <>
          <T>They asked us not to come back.</T>
          {visit && <Button title="Undo, that was a mistake" onPress={() => set({ result: null })} />}
        </>
      )}
      {kind === 'skip' && <T>Someone here is already part of the church. Walk on by.</T>}
      {kind === 'open' && canMark && <Button kind="main" title="Mark visited" onPress={() => mark(house)} />}

      {visit && kind === 'visited' && mode === 'choose' && (
        <>
          <Row gap={8}>
            {(['talked', 'no_answer', 'declined'] as VisitResult[]).map((result) => (
              <Button
                key={result}
                title={resultNames[result]}
                kind={visit.result === result ? 'main' : 'plain'}
                aria-pressed={visit.result === result}
                onPress={() => set({ result: visit.result === result ? null : result })}
                style={{ flex: 1, minHeight: 54, paddingHorizontal: 4 }}
              />
            ))}
          </Row>
          {questions.length + extras.length > 0 && (
            <Button
              kind="main"
              title={
                answered
                  ? `Survey, ${answered} of ${questions.length} answered`
                  : questions.length
                    ? 'Take the survey'
                    : 'What was handed out'
              }
              onPress={() => setMode('survey')}
            />
          )}
          <Row style={{ justifyContent: 'space-between', marginBottom: -8 }}>
            <Link title="Wrong house?" onPress={() => setMode('move')} />
            <Link title="Do not return" tone={color.danger} onPress={() => setMode('never')} />
          </Row>
        </>
      )}
      {visit && mode === 'move' && (
        <>
          <T weight={600}>Move this visit to</T>
          <Row wrap gap={8}>
            {near.map(({ house: other }) => (
              <Button
                key={other.id}
                kind="main"
                title={other.address}
                onPress={() => {
                  set({ houseId: other.id })
                  onMoved(other.id)
                }}
              />
            ))}
            <Button
              title="Remove it"
              onPress={() => {
                set({ removed: true })
                setMode('choose')
              }}
            />
            <Button title="Cancel" onPress={() => setMode('choose')} />
          </Row>
        </>
      )}
      {visit && mode === 'never' && (
        <>
          <T>Everyone will skip this house from now on. Contact details kept here are deleted after 7 days.</T>
          <Row>
            <Button
              kind="stop"
              title="Do not return"
              style={{ flex: 1 }}
              onPress={() => {
                set({ result: 'do_not_return' })
                setMode('choose')
              }}
            />
            <Button title="Cancel" onPress={() => setMode('choose')} />
          </Row>
        </>
      )}
      <Sheet title={house.address} open={!!visit && mode === 'survey'} onClose={() => setMode('choose')}>
        {visit && (
          <Stack gap={22} style={{ paddingHorizontal: 20 }}>
            {[...questions, ...extras].map((question) => (
              <AnswerInput
                key={question.id}
                question={question}
                value={visit.answers[question.id] ?? null}
                onChange={(value) =>
                  set({
                    answers: { ...visit.answers, [question.id]: value },
                    result: visit.result ?? (questions.length ? 'talked' : null),
                  })
                }
              />
            ))}
            <Button kind="main" title="Save and keep walking" onPress={() => setMode('choose')} />
          </Stack>
        )}
      </Sheet>
    </Stack>
  )
}

function Finished({ visits, onBack }: { visits: Visit[]; onBack?: () => void }) {
  const { outingId, visits: waiting } = useOuting()
  const tally = ([...Object.entries(resultNames), [null, 'Visited, no result']] as const).map(([result, name]) => ({
    name,
    count: visits.filter((visit) => visit.result === result).length,
  }))
  return (
    <Screen title={`${plural(visits.length, 'house')} visited`} width={640}>
      <Panel pad>
        {tally.map(({ name, count }) => (
          <Stack key={name} gap={7}>
            <Row>
              <Grow>
                <T>{name}</T>
              </Grow>
              <T weight={600}>{count}</T>
            </Row>
            <Bar share={visits.length ? count / visits.length : 0} />
          </Stack>
        ))}
        {outingId && waiting.length > 0 && (
          <Notice>{`${plural(waiting.length, 'visit')} will send when your signal returns.`}</Notice>
        )}
        <T as="small">The house list has been erased from this device. Your path was never saved.</T>
        {onBack && <Button title="Go back, I'm not done" onPress={onBack} />}
        <Button kind="main" title="Done" onPress={() => router.replace('/outings')} />
      </Panel>
    </Screen>
  )
}
