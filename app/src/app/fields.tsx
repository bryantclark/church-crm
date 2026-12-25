import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { useAction, useChange, type Input, type Output } from '../lib/api'
import { keysOf, plural, toggle } from '../lib/format'
import { roleNames, useMe } from '../lib/roles'
import {
  Button,
  Field,
  Grow,
  Item,
  Link,
  List,
  Panel,
  Problem,
  Row,
  Screen,
  Select,
  Sheet,
  Stack,
  T,
  Toggle,
} from '../ui'

type CardField = Input<'saveField'>
type Form = Output<'listForms'>[number]

const types: Record<CardField['type'], string> = {
  text: 'Text',
  long_text: 'Long text',
  number: 'Number',
  date: 'Date',
  phone: 'Phone',
  email: 'Email',
  checkbox: 'Yes or no',
  choice: 'Choose one',
  multi_choice: 'Choose several',
}
const groups = { person: 'On a person card', house: 'On a house card', visit: 'On a visit' }

export default function Fields() {
  const { data: fields = [], error } = useAction('listFields')
  const { data: forms = [] } = useAction('listForms')
  const { pastor } = useMe()
  const [open, setOpen] = useState<CardField>()
  const [picked, setPicked] = useState<Pick<Form, 'name' | 'fieldIds'> & { id?: string }>()
  // An assistant links here to show the survey it wrote.
  const { survey } = useLocalSearchParams<{ survey?: string }>()
  const form = picked ?? forms.find(({ id }) => id === survey)
  const closeForm = () => {
    setPicked(undefined)
    router.setParams({ survey: undefined })
  }

  return (
    <Screen title="Card fields" back width={760}>
      <Problem error={error} />
      {keysOf(groups).map((appliesTo) => (
        <Stack key={appliesTo} gap={0}>
          <Heading
            title={groups[appliesTo]}
            add="Add field"
            onAdd={() =>
              setOpen({
                appliesTo,
                name: '',
                type: 'text',
                visibleTo: appliesTo === 'visit' ? ['pastor', 'admin', 'outreach'] : ['pastor', 'admin'],
              })
            }
          />
          <List
            items={fields.filter((field) => field.appliesTo === appliesTo)}
            empty="No fields yet"
            render={(field, first) => (
              <Item key={field.id} first={first} next onPress={() => setOpen(field)}>
                <Grow>
                  <T weight={600}>{field.name}</T>
                  <T as="small">
                    {types[field.type]}. {field.visibleTo.map((role) => roleNames[role]).join(', ')}
                  </T>
                </Grow>
              </Item>
            )}
          />
        </Stack>
      ))}
      {!pastor && <T as="small">Fields only the pastor can see aren&apos;t listed here.</T>}
      <Stack gap={0}>
        <Heading title="Surveys" add="Add survey" onAdd={() => setPicked({ name: '', fieldIds: [] })} />
        <List
          items={forms}
          empty="No surveys yet"
          render={(one, first) => (
            <Item key={one.id} first={first} next onPress={() => setPicked(one)}>
              <Grow>
                <T weight={600}>{one.name}</T>
                <T as="small">{plural(one.fieldIds.length, 'question')}</T>
              </Grow>
            </Item>
          )}
        />
      </Stack>
      <Sheet title={open?.id ? 'Change field' : 'New field'} open={!!open} onClose={() => setOpen(undefined)}>
        {open && <EditField start={open} onDone={() => setOpen(undefined)} />}
      </Sheet>
      <Sheet title={form?.id ? 'Change survey' : 'New survey'} open={!!form} onClose={closeForm}>
        {form && (
          <EditForm
            start={form}
            questions={fields.filter(
              ({ appliesTo, visibleTo }) => appliesTo === 'visit' && visibleTo.includes('outreach'),
            )}
            onDone={closeForm}
          />
        )}
      </Sheet>
    </Screen>
  )
}

const Heading = ({ title, add, onAdd }: { title: string; add: string; onAdd: () => void }) => (
  <Row style={{ paddingHorizontal: 4 }}>
    <Grow>
      <T as="h3">{title}</T>
    </Grow>
    <Link title={add} onPress={onAdd} />
  </Row>
)

function EditField({ start, onDone }: { start: CardField; onDone: () => void }) {
  const [field, setField] = useState(start)
  const [options, setOptions] = useState(start.options?.join('\n') ?? '')
  const { id } = start
  const save = useChange('saveField', onDone)
  const archive = useChange('archiveField', onDone)
  const set = (changes: Partial<CardField>) => setField({ ...field, ...changes })
  const choices = field.type === 'choice' || field.type === 'multi_choice'
  const viewers = (['pastor', 'admin', 'visitation', 'outreach'] as const).filter(
    (role) => role !== 'outreach' || field.appliesTo !== 'person',
  )
  return (
    <Stack style={{ paddingHorizontal: 20 }}>
      <Field title="Field name" value={field.name} onChangeText={(name) => set({ name })} />
      <Select
        title="Kind of answer"
        value={field.type}
        onChange={(type) => set({ type })}
        options={keysOf(types).map((value) => ({ value, name: types[value] }))}
      />
      {choices && <Field title="Choices, one per line" multiline value={options} onChangeText={setOptions} />}
      <Panel>
        <Item first>
          <T as="h3">Who can see it</T>
        </Item>
        {viewers.map((role) => (
          <Item key={role}>
            <Toggle
              title={roleNames[role]}
              about={role === 'pastor' ? 'Always' : undefined}
              disabled={role === 'pastor'}
              style={{ flex: 1 }}
              on={field.visibleTo.includes(role)}
              onChange={() => set({ visibleTo: toggle(field.visibleTo, role) })}
            />
          </Item>
        ))}
      </Panel>
      {field.appliesTo === 'person' && (
        <T as="small">Attendance takers only ever see names. Outreach volunteers never see person cards.</T>
      )}
      {field.appliesTo === 'visit' && <T as="small">Outreach volunteers need this one to fill in a survey.</T>}
      <Problem error={save.error ?? archive.error} />
      <Button
        kind="main"
        title="Save"
        disabled={!field.name.trim() || (choices && !options.trim()) || save.isPending}
        onPress={() =>
          save.mutate({
            ...field,
            options: choices
              ? options
                  .split('\n')
                  .map((option) => option.trim())
                  .filter(Boolean)
              : [],
          })
        }
      />
      {id && <Button kind="danger" title="Hide this field" onPress={() => archive.mutate({ id })} />}
      {id && <T as="small">Hiding a field keeps its answers.</T>}
    </Stack>
  )
}

function EditForm({
  start,
  questions,
  onDone,
}: {
  start: Pick<Form, 'name' | 'fieldIds'> & { id?: string }
  questions: Output<'listFields'>
  onDone: () => void
}) {
  const [name, setName] = useState(start.name)
  const [fieldIds, setFieldIds] = useState(start.fieldIds)
  const save = useChange('saveForm', onDone)
  return (
    <Stack style={{ paddingHorizontal: 20 }}>
      <Field title="Survey name" value={name} onChangeText={setName} />
      <Panel>
        <Item first>
          <T as="h3">Questions</T>
        </Item>
        {questions.map(({ id, name: question }) => (
          <Item key={id}>
            <Toggle
              title={question}
              on={fieldIds.includes(id)}
              onChange={() => setFieldIds(toggle(fieldIds, id))}
              style={{ flex: 1 }}
            />
          </Item>
        ))}
      </Panel>
      <T as="small">Add more questions under &quot;On a visit&quot;.</T>
      <Problem error={save.error} />
      <Button
        kind="main"
        title="Save"
        disabled={!name.trim() || save.isPending}
        onPress={() => save.mutate({ id: start.id, name, fieldIds })}
      />
    </Stack>
  )
}
