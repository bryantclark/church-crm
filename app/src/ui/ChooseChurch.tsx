import { useEffect, useState } from 'react'
import { signOut, useAction, useChange } from '../lib/api'
import { roleNames } from '../lib/roles'
import { setSession } from '../lib/session'
import { Button, Link } from './buttons'
import { Centered } from './Centered'
import { Field } from './inputs'
import { Grow, Panel } from './layout'
import { Item, List } from './lists'
import { Problem } from './notices'
import { T } from './text'

/** Shown until someone picks a church. With only one, it is picked for them. */
export function ChooseChurch({ error }: { error: Error | null }) {
  const { data: churches = [] } = useAction('churches')
  const { data: canCreate } = useAction('canCreateChurch')
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [pastor, setPastor] = useState('')
  const create = useChange('createChurch', ({ id }) => setSession({ church: id }))
  const [only, second] = churches
  useEffect(() => {
    if (only && !second) setSession({ church: only.id })
  }, [only, second])

  if (adding) {
    return (
      <Centered title="Set up your church">
        <Panel pad>
          <Field title="Church name" value={name} onChangeText={setName} autoCapitalize="words" autoFocus />
          <Field title="Your name" value={pastor} onChangeText={setPastor} autoCapitalize="words" />
          <T as="small">You will be the pastor here. You can add more pastors later.</T>
          <Button
            kind="main"
            title="Create"
            disabled={!name.trim() || !pastor.trim() || create.isPending}
            onPress={() => create.mutate({ name, pastor })}
          />
          <Problem error={create.error} />
        </Panel>
        <Link title="Back" onPress={() => setAdding(false)} />
      </Centered>
    )
  }
  return (
    <Centered title={churches.length ? 'Choose a church' : 'Welcome'}>
      <Problem error={error} />
      {churches.length > 0 ? (
        <List
          items={churches}
          render={(church, first) => (
            <Item key={church.id} first={first} next onPress={() => setSession({ church: church.id })}>
              <Grow>
                <T as="name">{church.name}</T>
                <T as="small">{church.roles.map((role) => roleNames[role]).join(', ')}</T>
              </Grow>
            </Item>
          )}
        />
      ) : (
        <Panel pad>
          <T>
            If your church already uses Church Cards, ask your pastor to add this email under Roles and access. Then
            come back here.
          </T>
        </Panel>
      )}
      {canCreate && <Button title="Set up a new church" onPress={() => setAdding(true)} />}
      <Link title="Sign out" onPress={() => void signOut()} />
    </Centered>
  )
}
