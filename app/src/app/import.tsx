import { useState } from 'react'
import { useAction, useChange } from '../lib/api'
import { pickText } from '../lib/files'
import { keysOf, plural } from '../lib/format'
import { builtIn, guessTargets, readSheet, toPeople } from '../lib/spreadsheet'
import { Button, Done, Notice, Panel, Problem, Screen, Select, T } from '../ui'

export default function Import() {
  const { data: all } = useAction('listFields')
  const fields = all?.filter(({ appliesTo }) => appliesTo === 'person') ?? []
  const [sheet, setSheet] = useState<ReturnType<typeof readSheet>>()
  const [targets, setTargets] = useState<(string | null)[]>([])
  const save = useChange('importPeople', () => setSheet(undefined))
  const pick = async () => {
    const text = await pickText()
    if (!text) return
    const read = readSheet(text)
    save.reset()
    setTargets(guessTargets(read.columns, fields))
    setSheet(read)
  }
  const { people, problems } = toPeople(sheet?.rows ?? [], targets, fields)
  const options = [
    { value: null, name: 'Leave out' },
    ...keysOf(builtIn).map((value) => ({ value, name: builtIn[value] })),
    ...fields.map(({ id, name }) => ({ value: id, name })),
  ]

  const [example] = sheet?.rows ?? []
  const titleOf = (column: string, index: number) => {
    const cell = example?.[index]
    return `${column || `Column ${index + 1}`}${cell ? `, such as "${cell}"` : ''}`
  }

  return (
    <Screen title="Import people" back width={640}>
      {save.data && (
        <Panel pad>
          <Done>{`Added ${plural(save.data.added, 'person', 'people')}`}</Done>
        </Panel>
      )}
      {!sheet && (
        <Panel pad>
          <T>
            Export your list as a CSV file. In Excel or Google Sheets, that is under File, then Download or Save as.
          </T>
          <T>The first row should name each column, such as Name, Phone and Address.</T>
          <Button kind="main" title="Choose a file" disabled={!all} onPress={() => void pick()} />
        </Panel>
      )}
      {sheet && (
        <>
          <Panel pad>
            <T as="h2">What is in each column?</T>
            {sheet.columns.map((column, index) => (
              <Select<string | null>
                // oxlint-disable-next-line react/no-array-index-key -- Two columns can share a heading.
                key={index}
                title={titleOf(column, index)}
                options={options}
                value={targets[index] ?? null}
                onChange={(target) =>
                  setTargets(targets.map((old) => (old === target ? null : old)).with(index, target))
                }
              />
            ))}
          </Panel>
          {problems.noName > 0 && (
            <Notice>{`${plural(problems.noName, 'row')} without a name will be skipped.`}</Notice>
          )}
          {problems.badAddress > 0 && (
            <Notice>{`${plural(problems.badAddress, 'address', 'addresses')} will be left off, because the city, state or ZIP code is missing.`}</Notice>
          )}
          {problems.badAnswer > 0 && (
            <Notice>{`${plural(problems.badAnswer, 'cell')} will be left blank, because the value doesn't fit the field.`}</Notice>
          )}
          {problems.badStatus > 0 && (
            <Notice>{`${plural(problems.badStatus, 'person has', 'people have')} a status other than member, regular or visitor. They will be added as visitors.`}</Notice>
          )}
          {people.length > 5000 && <Notice>Import up to 5,000 people at a time.</Notice>}
          <Problem error={save.error} />
          <Button
            kind="main"
            big
            title={`Add ${plural(people.length, 'person', 'people')}`}
            disabled={!people.length || people.length > 5000 || save.isPending}
            onPress={() => save.mutate({ rows: people })}
          />
          <Button title="Choose a different file" onPress={() => void pick()} />
        </>
      )}
    </Screen>
  )
}
