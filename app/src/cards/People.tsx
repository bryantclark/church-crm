import { useState } from 'react'
import { useAction, type Output } from '../lib/api'
import { matches, nameOf, toggle } from '../lib/format'
import { Chip, Row, SearchBox, Stack, T } from '../ui'

export type PersonRow = Output<'listPeople'>[number]

/** Choose several people. Shows the chosen ones first, then whatever the search finds. */
export function PeoplePicker({
  chosen,
  onChange,
  label = 'Add someone',
}: {
  chosen: string[]
  onChange: (ids: string[]) => void
  label?: string
}) {
  const { data: people = [] } = useAction('listPeople')
  const [text, setText] = useState('')
  const picked = people.filter(({ id }) => chosen.includes(id))
  const others = people
    .filter(
      ({ id, name, address, status }) =>
        !chosen.includes(id) && (text ? matches(text, name, address) : status !== 'contact'),
    )
    .slice(0, 12)
  return (
    <Stack>
      <Row>
        <SearchBox label={label} value={text} onChangeText={setText} />
      </Row>
      <Row wrap gap={8}>
        {[...picked, ...others].map(({ id, name, address }) => (
          <Chip
            key={id}
            title={name ?? address ?? nameOf(name)}
            on={chosen.includes(id)}
            onPress={() => onChange(toggle(chosen, id))}
          />
        ))}
      </Row>
      {!!text && !others.length && <T as="small">No one else matches.</T>}
    </Stack>
  )
}
