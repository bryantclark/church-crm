import { useState } from 'react'
import type { Input, Output } from '../lib/api'
import { keysOf, statusNames } from '../lib/format'
import { Button, Field, Row, Select, Stack, T, Toggle } from '../ui'

export type PersonChanges = Omit<Input<'savePerson'>, 'id'>

type EditPersonProps = { person: Output<'getPerson'>; onChange: (changes: PersonChanges) => void }

/** Name and status. A contact's name is kept only when they agreed to it. */
export function EditPerson({ person: { name, status, consentAt }, onChange }: EditPersonProps) {
  const [asking, setAsking] = useState(false)
  const answer = (changes: PersonChanges) => {
    onChange({ status: 'contact', ...changes })
    setAsking(false)
  }
  return (
    <Stack style={{ paddingHorizontal: 20, paddingBottom: 20 }}>
      {status === 'contact' && !name && (
        <Toggle
          title="They agreed we can keep their name"
          on={!!consentAt}
          onChange={(consent) => onChange({ consent })}
        />
      )}
      {(status !== 'contact' || !!consentAt || !!name) && (
        <Field
          title="Name, or leave blank"
          value={name ?? ''}
          onSave={(typed) => onChange({ name: typed })}
          autoCapitalize="words"
          autoFocus={!name}
        />
      )}
      <Select
        title="Status"
        value={status}
        onChange={(chosen) => {
          const mustAsk = chosen === 'contact' && !!name && !consentAt
          setAsking(mustAsk)
          if (!mustAsk) onChange({ status: chosen })
        }}
        options={keysOf(statusNames).map((value) => ({ value, name: statusNames[value] }))}
      />
      {asking && (
        <>
          <T>A contact is someone met through outreach. Did they agree we can keep their name?</T>
          <Row>
            <Button kind="main" title="They agreed" onPress={() => answer({ consent: true })} />
            <Button title="Leave it off" onPress={() => answer({ name: null })} />
          </Row>
        </>
      )}
    </Stack>
  )
}
