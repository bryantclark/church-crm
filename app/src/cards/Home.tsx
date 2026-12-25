import { router } from 'expo-router'
import { useState } from 'react'
import type { Output } from '../lib/api'
import { splitAddress } from '../lib/place'
import { Grow, Item, Link, NumberTile, Row, T, color } from '../ui'
import { AddressField, type Address } from './AddressField'

type HomeProps = {
  home?: Output<'getPerson'>['houses'][number]
  editing: boolean
  onChange: (changes: { address: Address | null }) => void
}

/** Where someone lives, and a way to change it. */
export function Home({ home, editing, onChange }: HomeProps) {
  const [moving, setMoving] = useState(false)
  if (editing && moving) {
    return (
      <Item first>
        <Grow>
          <AddressField
            onCancel={() => setMoving(false)}
            onPick={(address) => {
              onChange({ address })
              setMoving(false)
            }}
          />
        </Grow>
      </Item>
    )
  }
  const { number, street } = splitAddress(home?.address ?? '')
  return (
    <>
      {home && (
        <Item first next onPress={() => router.push(`/house/${home.id}`)}>
          <NumberTile>{number}</NumberTile>
          <Grow>
            <T as="name">{street}</T>
            <T as="small">
              {home.city}
              {home.hidden && ', hidden from maps'}
            </T>
          </Grow>
        </Item>
      )}
      {editing && (
        <Item first={!home}>
          <Row style={{ flex: 1 }}>
            <Link
              title={home ? 'Change address' : 'Add an address'}
              onPress={() => setMoving(true)}
              style={{ flex: 1 }}
            />
            {home && <Link title="Remove" tone={color.danger} onPress={() => onChange({ address: null })} />}
          </Row>
        </Item>
      )}
    </>
  )
}
