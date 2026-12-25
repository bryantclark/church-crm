import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { AnswerInput } from '../cards/answers'
import { useAction, useChange, type Output } from '../lib/api'
import { plural, splitAddress, toggle } from '../lib/format'
import {
  Button,
  Chip,
  DateField,
  Field,
  Label,
  Link,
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
import type { Point } from '../ui/map/layers'
import { Map } from '../ui/map/Map'

type House = Pick<Output<'housesInside'>[number], 'id' | 'address' | 'lon' | 'lat' | 'doNotVisit'>

export default function PlanPage() {
  const { id } = useLocalSearchParams<{ id?: string }>()
  const { data: outings } = useAction('listOutings')
  const { data: outing, error } = useAction('getOuting', id ? { id } : null)
  const { data: forms } = useAction('listForms')
  const { data: church } = useAction('getChurch')
  const { data: fields } = useAction('listFields')
  if (!forms || !church || !fields || !outings || (id && !outing))
    return (
      <Screen title="Plan an outing" back>
        <Problem error={error} />
      </Screen>
    )
  return (
    <Plan
      key={id}
      existing={outing}
      forms={forms}
      church={church}
      fields={fields.filter(({ appliesTo }) => appliesTo === 'visit')}
      volunteers={outings.find((one) => one.id === id)?.volunteers.map((one) => one.id) ?? []}
    />
  )
}

const nextSaturday = (hour: number) => {
  const date = new Date()
  date.setDate(date.getDate() + ((6 - date.getDay() + 7) % 7 || 7))
  date.setHours(hour, 0, 0, 0)
  return date
}

function Plan({
  existing,
  forms,
  church,
  fields,
  volunteers,
}: {
  existing?: Output<'getOuting'>
  forms: Output<'listForms'>
  church: Output<'getChurch'>
  fields: Output<'listFields'>
  volunteers: string[]
}) {
  const wide = useWide()
  const { data: staff = [] } = useAction('listStaff')
  const [name, setName] = useState(existing?.name ?? 'Saturday outreach')
  const [startsAt, setStartsAt] = useState(() => (existing ? new Date(existing.startsAt) : nextSaturday(10)))
  const [endsAt, setEndsAt] = useState(() => (existing ? new Date(existing.endsAt) : nextSaturday(12)))
  const [formId, setFormId] = useState(existing ? existing.formId : (forms[0]?.id ?? null))
  const [who, setWho] = useState(volunteers)
  const [defaults, setDefaults] = useState<Record<string, unknown>>(
    Object.fromEntries(existing?.defaults.map(({ id, value }) => [id, value]) ?? []),
  )
  const [houses, setHouses] = useState<House[]>(existing?.houses ?? [])
  const [chosen, setChosen] = useState(() => new Set(houses.map(({ id }) => id)))
  const [outline, setOutline] = useState<Point[]>([])
  const find = useChange('housesInside', (found) => {
    setHouses((all) => [...all, ...found.filter(({ id }) => !all.some((house) => house.id === id))])
    setChosen((ids) => new Set([...ids, ...found.filter(({ doNotVisit }) => !doNotVisit).map(({ id }) => id)]))
    setOutline([])
  })
  const save = useChange('saveOuting', ({ id }) => router.replace(`/outing/${id}`))
  const remove = useChange('deleteOuting', () => router.replace('/outings'))

  const setDate = (date: Date) => {
    const on = (time: Date) =>
      new Date(date.getFullYear(), date.getMonth(), date.getDate(), time.getHours(), time.getMinutes())
    setStartsAt(on(startsAt))
    setEndsAt(on(endsAt))
  }
  const asked = forms.find(({ id }) => id === formId)?.fieldIds ?? []
  const extras = fields.filter(({ id }) => !asked.includes(id))
  const missing = !name.trim()
    ? 'Give the outing a name.'
    : endsAt <= startsAt
      ? 'The end time is before the start.'
      : !chosen.size
        ? 'Draw around the homes to visit.'
        : !who.length
          ? 'Pick at least one volunteer.'
          : ''
  const middle = church.lon !== null && church.lat !== null ? { lon: church.lon, lat: church.lat } : undefined

  const map = (
    <Panel style={{ flexGrow: 999, flexBasis: wide ? 480 : undefined }}>
      <Map
        inPage
        label="Tap around the homes to visit"
        style={{ height: wide ? 560 : 340 }}
        outline={outline}
        center={houses.length ? undefined : middle}
        zoom={16}
        dots={houses.map(({ id, address, lon, lat, doNotVisit }) => ({
          id,
          lon,
          lat,
          text: splitAddress(address).number,
          size: 11,
          line: chosen.has(id) ? color.blue : '#c6d5e6',
          fill: doNotVisit ? '#5b6c82' : chosen.has(id) ? color.blue : '#f3f7fb',
          fg: chosen.has(id) || doNotVisit ? '#ffffff' : color.soft,
        }))}
        onDot={
          outline.length
            ? undefined
            : (id) => {
                if (!houses.find((house) => house.id === id)?.doNotVisit) setChosen(new Set(toggle([...chosen], id)))
              }
        }
        onTap={(point) => setOutline([...outline, point])}
      />
      <Stack style={{ padding: 20 }}>
        <T as="h2">{plural(chosen.size, 'house')}</T>
        <T as="small">
          {outline.length
            ? 'Keep tapping corners until the shape covers the homes.'
            : houses.length
              ? 'Tap a house to leave it out, or tap the street to draw around more.'
              : 'Tap the map to draw a shape around the homes to visit.'}
        </T>
        {outline.length > 0 && (
          <Row wrap gap={8}>
            <Button
              kind="main"
              title="Add these homes"
              disabled={outline.length < 3 || find.isPending}
              onPress={() => find.mutate({ outline })}
            />
            <Button title="Undo" onPress={() => setOutline(outline.slice(0, -1))} />
            <Button title="Clear" onPress={() => setOutline([])} />
          </Row>
        )}
        {find.data?.length === 0 && !outline.length && (
          <Notice>No homes found there. The address list may not cover this area yet.</Notice>
        )}
        {chosen.size > 0 && !outline.length && (
          <Link
            title="Start over"
            onPress={() => {
              setHouses([])
              setChosen(new Set())
            }}
          />
        )}
        <Problem error={find.error} />
      </Stack>
    </Panel>
  )

  return (
    <Screen title={existing ? 'Change the outing' : 'Plan an outing'} back width={1300}>
      <Row wrap gap={20} style={{ alignItems: 'flex-start', flexDirection: wide ? 'row' : 'column' }}>
        <Stack style={wide ? { flexGrow: 1, flexBasis: 360 } : { width: '100%' }}>
          <Panel pad>
            <Field title="Name" value={name} onChangeText={setName} />
            <DateField title="Date" mode="date" value={startsAt} onChange={setDate} />
            <Row>
              <DateField title="Starts" mode="time" value={startsAt} onChange={setStartsAt} />
              <DateField title="Ends" mode="time" value={endsAt} onChange={setEndsAt} />
            </Row>
            <T as="small">Volunteers can see these houses only between the start and end time.</T>
          </Panel>
          {!wide && map}
          <Panel pad>
            <Label title="Volunteers">
              <Row wrap gap={8}>
                {staff
                  .filter(({ roles }) => roles.some((role) => role !== 'attendance' && role !== 'visitation'))
                  .map(({ id, name }) => (
                    <Chip
                      key={id}
                      title={name}
                      on={who.includes(id)}
                      onPress={() => setWho(toggle(who, id))}
                      style={!who.includes(id) && { backgroundColor: color.tint }}
                    />
                  ))}
              </Row>
            </Label>
            <Select
              title="Survey"
              value={formId}
              onChange={setFormId}
              options={[
                { value: null, name: 'No survey' },
                ...forms.map(({ id, name, fieldIds }) => ({
                  value: id,
                  name,
                  about: plural(fieldIds.length, 'question'),
                })),
              ]}
            />
            {extras.map((field) => (
              <AnswerInput
                live
                key={field.id}
                question={{ ...field, name: `${field.name}, at every house` }}
                value={defaults[field.id] ?? null}
                onChange={(value) => setDefaults({ ...defaults, [field.id]: value })}
              />
            ))}
          </Panel>
          {!!missing && <Notice>{missing}</Notice>}
          <Problem error={save.error ?? remove.error} />
          <Button
            kind="main"
            big
            title={existing ? 'Save' : 'Create the outing'}
            disabled={!!missing || save.isPending}
            onPress={() =>
              save.mutate({
                id: existing?.id,
                name,
                startsAt: startsAt.toISOString(),
                endsAt: endsAt.toISOString(),
                formId,
                volunteerIds: who,
                houseIds: [...chosen],
                defaults: defaults as never,
              })
            }
          />
          {existing && (
            <Button
              kind="danger"
              title="Delete the outing and its visits"
              onPress={() => remove.mutate({ id: existing.id })}
            />
          )}
        </Stack>
        {wide && map}
      </Row>
    </Screen>
  )
}
