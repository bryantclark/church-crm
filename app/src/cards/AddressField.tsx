import { useDeferredValue, useState } from 'react'
import { useAction, type Input } from '../lib/api'
import { Button, Field, Item, List, Row, Stack, T } from '../ui'
import type { Point } from '../ui/map/layers'

export type Address = NonNullable<Input<'savePerson'>['address']>
const blank = { address: '', unit: '', city: '', state: '', zip: '' }

/** Search the public address list, or type one that is missing from it. */
export function AddressField({
  onPick,
  onCancel,
}: {
  onPick: (address: Address & Partial<Point>) => void
  onCancel: () => void
}) {
  const [text, setText] = useState('')
  const [typed, setTyped] = useState<typeof blank>()
  const search = useDeferredValue(text.trim())
  const { data: found = [] } = useAction('searchAddresses', search.length > 2 ? { text: search } : null)
  const part = (title: string, key: keyof typeof blank, flex = 1) => (
    <Field
      title={title}
      value={typed![key]}
      onChangeText={(value) => setTyped({ ...typed!, [key]: value })}
      style={{ flex }}
    />
  )

  if (typed)
    return (
      <Stack>
        <Row>
          {part('Street address', 'address', 3)}
          {part('Unit', 'unit')}
        </Row>
        <Row>
          {part('City', 'city', 3)}
          {part('State', 'state')}
          {part('ZIP', 'zip', 2)}
        </Row>
        <Row>
          <Button
            kind="main"
            title="Use this address"
            style={{ flex: 1 }}
            onPress={() => onPick(typed)}
            disabled={
              !typed.address.trim() ||
              !typed.city.trim() ||
              !/^[a-z]{2}$/i.test(typed.state.trim()) ||
              !/^\d{5}$/.test(typed.zip.trim())
            }
          />
          <Button title="Cancel" onPress={onCancel} />
        </Row>
      </Stack>
    )
  return (
    <Stack>
      <Field
        title="Street address"
        placeholder="Start typing, such as 424 Birch"
        value={text}
        onChangeText={setText}
        autoFocus
      />
      {found.length > 0 && (
        <List
          items={found}
          render={(row, first) => (
            <Item key={JSON.stringify(row)} first={first} onPress={() => onPick(row)}>
              <T weight={500} style={{ flex: 1 }}>
                {row.address}
                {row.unit && ` ${row.unit}`}
              </T>
              <T as="small">
                {row.city}, {row.state} {row.zip}
              </T>
            </Item>
          )}
        />
      )}
      <Row>
        <Button title="Type it in full" style={{ flex: 1 }} onPress={() => setTyped({ ...blank, address: text })} />
        <Button title="Cancel" onPress={onCancel} />
      </Row>
    </Stack>
  )
}
