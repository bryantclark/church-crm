import type { Role } from '@church-cards/server/actions'
import { Plus } from 'lucide-react-native'
import { useState } from 'react'
import { useAction, useChange } from '../lib/api'
import { dayTime, keysOf, nameOf, toggle } from '../lib/format'
import { roleNames, roleSees, useMe } from '../lib/roles'
import { Button, Chip, Field, Grow, Item, Link, List, Panel, Problem, Row, Screen, Stack, T, color } from '../ui'
import { viewAs } from '../ui/Account'

const roles = keysOf(roleNames)
const did: Record<string, string> = {
  open: 'opened a card',
  open_house: 'opened a house',
  export: 'exported everything',
  import: 'imported a spreadsheet',
  delete: 'deleted a card',
}

export default function Access() {
  const { pastor } = useMe()
  const { data: staff = [], error } = useAction('listStaff')
  const { data: log } = useAction('listLog', pastor ? undefined : null)
  const set = useChange('setStaff')
  const [adding, setAdding] = useState(false)
  const pastors = staff.filter((one) => one.roles.includes('pastor')).length

  return (
    <Screen title="Roles and access" back width={1100}>
      <Problem error={error ?? set.error} />
      <Row wrap gap={24} style={{ alignItems: 'flex-start' }}>
        <Stack style={{ flexGrow: 2, flexBasis: 330, maxWidth: '100%' }}>
          <T as="h3">Staff and volunteers</T>
          <List
            items={staff}
            render={({ id, name, email, roles: held }, first) => (
              <Item
                key={id}
                first={first}
                style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10, paddingVertical: 16 }}
              >
                <Grow>
                  <T weight={600}>{name}</T>
                  <T as="small">{email}</T>
                </Grow>
                <Row wrap gap={6}>
                  {roles.map((role) => (
                    <Chip
                      key={role}
                      title={roleNames[role]}
                      on={held.includes(role)}
                      disabled={!pastor || set.isPending || (role === 'pastor' && held.includes(role) && pastors === 1)}
                      onPress={() => set.mutate({ email, name, roles: toggle(held, role) })}
                      style={[{ paddingHorizontal: 12 }, !held.includes(role) && { backgroundColor: color.tint }]}
                    />
                  ))}
                </Row>
              </Item>
            )}
          />
          {!pastor && <T as="small">Only the pastor can change roles.</T>}
          {pastor &&
            (adding ? (
              <AddStaff onDone={() => setAdding(false)} />
            ) : (
              <Button icon={Plus} title="Add someone" onPress={() => setAdding(true)} />
            ))}
        </Stack>
        <Stack style={{ flexGrow: 1, flexBasis: 330, maxWidth: '100%' }}>
          <T as="h3">What each role sees</T>
          <List
            items={roles}
            render={(role, first) => (
              <Item key={role} first={first}>
                <Grow>
                  <T weight={600}>{roleNames[role]}</T>
                  <T as="small">{roleSees[role]}</T>
                </Grow>
                {pastor && role !== 'pastor' && <Link title="View as" onPress={() => viewAs(role)} />}
              </Item>
            )}
          />
          {log && (
            <>
              <T as="h3">Recently opened</T>
              <List
                items={log.slice(0, 30)}
                empty="Nothing yet"
                render={({ id, user, action, person, at }, first) => (
                  <Item key={id} first={first}>
                    <Grow>
                      <T>
                        <T weight={600}>{user ?? 'Someone who left'}</T>{' '}
                        {action === 'open' && person
                          ? `opened ${nameOf(person)}`
                          : (did[action] ?? 'used an assistant')}
                      </T>
                      <T as="small">{dayTime(at)}</T>
                    </Grow>
                  </Item>
                )}
              />
            </>
          )}
        </Stack>
      </Row>
    </Screen>
  )
}

function AddStaff({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [chosen, setChosen] = useState<Role[]>([])
  const add = useChange('setStaff', onDone)
  return (
    <Panel pad>
      <Field title="Name" value={name} onChangeText={setName} autoCapitalize="words" autoFocus />
      <Field title="Email" value={email} onChangeText={setEmail} inputMode="email" autoCapitalize="none" />
      <Row wrap gap={6}>
        {roles.map((role) => (
          <Chip
            key={role}
            title={roleNames[role]}
            on={chosen.includes(role)}
            onPress={() => setChosen(toggle(chosen, role))}
            style={!chosen.includes(role) && { backgroundColor: color.tint }}
          />
        ))}
      </Row>
      <T as="small">They sign in with this email. No password needed.</T>
      <Problem error={add.error} />
      <Row>
        <Button
          kind="main"
          title="Add"
          style={{ flex: 1 }}
          disabled={!name.trim() || !/.+@.+\..+/.test(email) || !chosen.length || add.isPending}
          onPress={() => add.mutate({ email: email.trim(), name, roles: chosen })}
        />
        <Button title="Cancel" onPress={onDone} />
      </Row>
    </Panel>
  )
}
