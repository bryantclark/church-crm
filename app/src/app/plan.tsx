import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { AnswerInput } from '../cards/answers'
import { useAction, useChange, type Input, type Output } from '../lib/api'
import { plural, toggle } from '../lib/format'
import { pointOf } from '../lib/place'
import { canWalk } from '../lib/roles'
import { DrawHouses, useHouses } from '../outing/DrawHouses'
import {
  Button,
  Chip,
  Confirm,
  DateField,
  Field,
  Label,
  Notice,
  Panel,
  Problem,
  Row,
  Screen,
  Select,
  Stack,
  T,
  color,
  useWide,
} from '../ui'

export default function PlanPage() {
  const { id } = useLocalSearchParams<{ id?: string }>()
  // The form starts from these, so an old copy would undo what someone else just changed.
  const list = useAction('listOutings', undefined, { reload: true })
  const chosen = useAction('getOuting', id ? { id } : null, { reload: true })
  const [isReady, setIsReady] = useState(false)
  const isFresh = [list, ...(id ? [chosen] : [])].every((one) => one.isFetchedAfterMount && !one.error)
  // Once the form is open, a refresh that fails must not close it.
  if (isFresh && !isReady) setIsReady(true)
  const { data: forms } = useAction('listForms')
  const { data: church } = useAction('getChurch')
  const { data: fields } = useAction('listFields')
  const outings = list.data
  const outing = chosen.data
  if (!isReady || !forms || !church || !fields || !outings || (id && !outing)) {
    return (
      <Screen title="Plan an outing" back>
        <Problem error={list.error ?? chosen.error} />
      </Screen>
    )
  }
  return (
    <Plan
      key={id}
      existing={outing}
      forms={forms}
      church={church}
      fields={fields.filter(({ appliesTo }) => appliesTo === 'visit')}
      volunteerIds={outings.find((one) => one.id === id)?.volunteers.map((one) => one.id) ?? []}
    />
  )
}

const nextSaturday = (hour: number) => {
  const date = new Date()
  date.setDate(date.getDate() + ((6 - date.getDay() + 7) % 7 || 7))
  date.setHours(hour, 0, 0, 0)
  return date
}

/** The same time on another day. */
const moveTo = (day: Date, time: Date) =>
  new Date(day.getFullYear(), day.getMonth(), day.getDate(), time.getHours(), time.getMinutes())

type Draft = Omit<Input<'saveOuting'>, 'endsAt' | 'houseIds' | 'startsAt'> &
  Required<Pick<Input<'saveOuting'>, 'defaults'>> & { startsAt: Date; endsAt: Date }

const newDraft = (formId: string | null): Draft => ({
  name: 'Saturday outreach',
  startsAt: nextSaturday(10),
  endsAt: nextSaturday(12),
  formId,
  volunteerIds: [],
  defaults: {},
})

const draftOf = (outing: Output<'getOuting'>, volunteerIds: string[]): Draft => ({
  id: outing.id,
  name: outing.name,
  startsAt: new Date(outing.startsAt),
  endsAt: new Date(outing.endsAt),
  formId: outing.formId,
  volunteerIds,
  defaults: Object.fromEntries(outing.defaults.map(({ id, value }) => [id, value])),
})

function whatIsMissing({ name, startsAt, endsAt, volunteerIds }: Draft, houses: number) {
  if (!name.trim()) return 'Give the outing a name.'
  if (endsAt <= startsAt) return 'The end time is before the start.'
  if (!houses) return 'Draw around the homes to visit.'
  return volunteerIds.length ? null : 'Pick at least one volunteer.'
}

type PlanProps = {
  existing?: Output<'getOuting'>
  forms: Output<'listForms'>
  church: Output<'getChurch'>
  fields: Output<'listFields'>
  volunteerIds: string[]
}

function Plan({ existing, forms, church, fields, volunteerIds }: PlanProps) {
  const wide = useWide()
  const { data: staff = [] } = useAction('listStaff')
  const [draft, setDraft] = useState(() =>
    existing ? draftOf(existing, volunteerIds) : newDraft(forms[0]?.id ?? null),
  )
  const set = (changes: Partial<Draft>) => setDraft((before) => ({ ...before, ...changes }))
  const houses = useHouses(existing?.houses)
  const save = useChange('saveOuting', ({ id }) => router.replace(`/outing/${id}`))
  const remove = useChange('deleteOuting', () => router.replace('/outings'))

  const { name, startsAt, endsAt, formId, defaults } = draft
  const asked = forms.find(({ id }) => id === formId)?.fieldIds ?? []
  const missing = whatIsMissing(draft, houses.chosen.size)
  const map = <DrawHouses houses={houses} start={pointOf(church)} />

  return (
    <Screen title={existing ? 'Change the outing' : 'Plan an outing'} back width={1300}>
      <Row wrap gap={20} style={{ alignItems: 'flex-start', flexDirection: wide ? 'row' : 'column' }}>
        <Stack style={wide ? { flexGrow: 1, flexBasis: 360 } : { width: '100%' }}>
          <Panel pad>
            <Field title="Name" value={name} onChangeText={(typed) => set({ name: typed })} />
            <DateField
              title="Date"
              mode="date"
              value={startsAt}
              onChange={(day) => set({ startsAt: moveTo(day, startsAt), endsAt: moveTo(day, endsAt) })}
            />
            <Row>
              <DateField title="Starts" mode="time" value={startsAt} onChange={(at) => set({ startsAt: at })} />
              <DateField title="Ends" mode="time" value={endsAt} onChange={(at) => set({ endsAt: at })} />
            </Row>
            <T as="small">Volunteers can see these houses only between the start and end time.</T>
          </Panel>
          {!wide && map}
          <Panel pad>
            <Label title="Volunteers">
              <Row wrap gap={8}>
                {staff.filter(canWalk).map((one) => {
                  const on = draft.volunteerIds.includes(one.id)
                  return (
                    <Chip
                      key={one.id}
                      title={one.name}
                      on={on}
                      onPress={() => set({ volunteerIds: toggle(draft.volunteerIds, one.id) })}
                      style={!on && { backgroundColor: color.tint }}
                    />
                  )
                })}
              </Row>
            </Label>
            <Select
              title="Survey"
              value={formId}
              onChange={(id) => set({ formId: id })}
              options={[
                { value: null, name: 'No survey' },
                ...forms.map((form) => ({
                  value: form.id,
                  name: form.name,
                  about: plural(form.fieldIds.length, 'question'),
                })),
              ]}
            />
            {fields
              .filter(({ id }) => !asked.includes(id))
              .map((field) => (
                <AnswerInput
                  live
                  key={field.id}
                  question={{ ...field, name: `${field.name}, at every house` }}
                  value={defaults[field.id] ?? null}
                  onChange={(value) => set({ defaults: { ...defaults, [field.id]: value } })}
                />
              ))}
          </Panel>
          {missing && <Notice>{missing}</Notice>}
          <Problem error={save.error ?? remove.error} />
          <Button
            kind="main"
            big
            title={existing ? 'Save' : 'Create the outing'}
            disabled={!!missing || save.isPending}
            onPress={() =>
              save.mutate({
                ...draft,
                startsAt: startsAt.toISOString(),
                endsAt: endsAt.toISOString(),
                houseIds: [...houses.chosen],
              })
            }
          />
          {existing && (
            <Confirm
              title="Delete this outing"
              about="This deletes the outing with every visit and survey answer from it, for good."
              onConfirm={() => remove.mutate({ id: existing.id })}
            />
          )}
        </Stack>
        {wide && map}
      </Row>
    </Screen>
  )
}
