import { AnswerInput } from '../cards/answers'
import { resultNames, time } from '../lib/format'
import { splitAddress } from '../lib/place'
import { Button, Grow, Link, NumberTile, Row, Sheet, Stack, T, color } from '../ui'
import {
  change,
  mark,
  stateOf,
  useOuting,
  visitAt,
  type House,
  type HouseState,
  type Outing,
  type Visit,
} from './store'
import { nearest } from './track'

const meanings: Record<HouseState, string> = {
  barred: 'Do not visit',
  visited: 'Already visited',
  skip: 'Skip, already connected',
  open: 'Not visited yet',
}
const notes: Partial<Record<HouseState, string>> = {
  barred: 'They asked us not to come back.',
  skip: 'Someone here is already part of the church. Walk on by.',
}
const quickResults = ['talked', 'no_answer', 'declined'] as const
/** What they are in the middle of, when it is more than a tap. */
export type Mode = 'move' | 'never' | 'survey'
type Changes = Parameters<typeof change>[1]

type HouseVisitProps = {
  house: House
  outing: Outing
  onMoved: (houseId: string) => void
  mode?: Mode
  onMode: (mode?: Mode) => void
  canMark: boolean
}

/** What happened at one house, and what to do next. */
export function HouseVisit({ house, outing, onMoved, mode, onMode, canMark }: HouseVisitProps) {
  // A finished outing is only for looking back, so there is no outing to save to.
  const { visits, outingId } = useOuting()
  const found = visitAt(visits, house.id)
  const visit = found?.mine && outingId ? found : null
  const state = stateOf(house, visits)
  const { number, street } = splitAddress(house.address)
  const set = (changes: Changes) => visit && change(visit.id, changes)
  const done = () => onMode()

  return (
    <Stack>
      <Row gap={14}>
        <NumberTile size={62}>{number}</NumberTile>
        <Grow>
          <T as="h2">
            {street}
            {house.unit && ` ${house.unit}`}
          </T>
          <T tone={color.soft}>{visit ? `Marked visited at ${time(visit.visitedAt)}` : meanings[state]}</T>
        </Grow>
      </Row>
      {notes[state] && <T>{notes[state]}</T>}
      {state === 'barred' && visit && <Button title="Undo, that was a mistake" onPress={() => set({ result: null })} />}
      {state === 'open' && canMark && <Button kind="main" title="Mark visited" onPress={() => mark(house)} />}

      {visit && state === 'visited' && !mode && (
        <>
          <Row gap={8}>
            {quickResults.map((result) => (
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
          <SurveyButton outing={outing} visit={visit} onPress={() => onMode('survey')} />
          <Row style={{ justifyContent: 'space-between', marginBottom: -8 }}>
            <Link title="Wrong house?" onPress={() => onMode('move')} />
            <Link title="Do not return" tone={color.danger} onPress={() => onMode('never')} />
          </Row>
        </>
      )}
      {visit && mode === 'move' && (
        <Move
          options={outing.houses.filter((one) => one.id !== house.id && stateOf(one, visits) === 'open')}
          from={house}
          onPick={(houseId) => {
            set({ houseId })
            onMoved(houseId)
          }}
          onRemove={() => {
            set({ removed: true })
            done()
          }}
          onCancel={done}
        />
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
                done()
              }}
            />
            <Button title="Cancel" onPress={done} />
          </Row>
        </>
      )}
      <Sheet title={house.address} open={!!visit && mode === 'survey'} onClose={done}>
        {visit && <Survey outing={outing} visit={visit} onChange={set} onDone={done} />}
      </Sheet>
    </Stack>
  )
}

/** The survey, then anything handed out at every house that the survey does not ask about. */
const questionsOf = ({ questions, defaults }: Outing) => [
  ...questions,
  ...defaults.filter(({ id, value }) => value !== null && !questions.some((question) => question.id === id)),
]

function SurveyButton({ outing, visit, onPress }: { outing: Outing; visit: Visit; onPress: () => void }) {
  const { questions } = outing
  if (!questionsOf(outing).length) return null
  const answered = questions.filter(({ id }) => (visit.answers[id] ?? null) !== null).length
  const invitation = questions.length ? 'Take the survey' : 'What was handed out'
  return (
    <Button
      kind="main"
      title={answered ? `Survey, ${answered} of ${questions.length} answered` : invitation}
      onPress={onPress}
    />
  )
}

type SurveyProps = { outing: Outing; visit: Visit; onChange: (changes: Changes) => void; onDone: () => void }

const Survey = ({ outing, visit, onChange, onDone }: SurveyProps) => (
  <Stack gap={22} style={{ paddingHorizontal: 20 }}>
    {questionsOf(outing).map((question) => (
      <AnswerInput
        key={question.id}
        question={question}
        value={visit.answers[question.id] ?? null}
        onChange={(value) =>
          onChange({
            answers: { ...visit.answers, [question.id]: value },
            result: visit.result ?? (outing.questions.length ? 'talked' : null),
          })
        }
      />
    ))}
    <Button kind="main" title="Save and keep walking" onPress={onDone} />
  </Stack>
)

type MoveProps = {
  options: House[]
  from: House
  onPick: (houseId: string) => void
  onRemove: () => void
  onCancel: () => void
}

const Move = ({ options, from, onPick, onRemove, onCancel }: MoveProps) => (
  <>
    <T weight={600}>Move this visit to</T>
    <Row wrap gap={8}>
      {nearest(options, from)
        .slice(0, 4)
        .map(({ house }) => (
          <Button key={house.id} kind="main" title={house.address} onPress={() => onPick(house.id)} />
        ))}
      <Button title="Remove it" onPress={onRemove} />
      <Button title="Cancel" onPress={onCancel} />
    </Row>
  </>
)
