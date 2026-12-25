import type { Role } from '@church-cards/server/actions'
import { useState } from 'react'
import { signOut } from '../lib/api'
import { queries } from '../lib/api'
import { roleNames, roleSees, useMe } from '../lib/roles'
import { setSession, useSession } from '../lib/session'
import { Avatar, Button, Grow, Item, Link, Row, Stack, Sun, T, Tap } from './basics'
import { Glass } from './Glass'
import { Options, Sheet } from './Sheet'

export function viewAs(role: Role | null) {
  setSession({ viewAs: role })
  void queries.resetQueries()
}

/** Your church and role. A pastor can also see the app as any other role. */
export function AccountButton({ row }: { row?: boolean }) {
  const [open, setOpen] = useState(false)
  const { church, churches, roles, isPastor } = useMe()
  const { viewAs: viewing } = useSession()
  if (!church) return null
  const roleText = roles.map((role) => roleNames[role]).join(', ')
  return (
    <>
      {row
        ? <Tap aria-label="Account" onPress={() => setOpen(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10 }}>
            <Avatar name={church.name} /><Grow><T weight={600} size={15} numberOfLines={1}>{church.name}</T><T as="small">{roleText}</T></Grow>
          </Tap>
        : <Tap aria-label="Account" onPress={() => setOpen(true)}><Glass style={{ borderRadius: 22 }}><Avatar name={church.name} size={44} /></Glass></Tap>}
      <Sheet title={isPastor ? 'See the app as' : church.name} open={open} onClose={() => setOpen(false)}>
        {isPastor
          ? <Options<Role | null>
              value={viewing}
              options={[{ value: null, name: 'Yourself', about: roleSees.pastor }, ...(Object.keys(roleNames) as Role[])
                .filter((role) => role !== 'pastor').map((role) => ({ value: role, name: roleNames[role], about: roleSees[role] }))]}
              onPick={(role) => { setOpen(false); viewAs(role) }} />
          : roles.map((role, index) => (
              <Item key={role} first={!index}><Grow><T weight={600}>{roleNames[role]}</T><T as="small">{roleSees[role]}</T></Grow></Item>
            ))}
        <Stack style={{ padding: 18 }}>
          {churches!.length > 1 && <Button title="Switch church" onPress={() => { setOpen(false); setSession({ church: null, viewAs: null }); queries.clear() }} />}
          <Button title="Sign out" onPress={() => { setOpen(false); void signOut() }} />
        </Stack>
      </Sheet>
    </>
  )
}

export function PreviewBar() {
  const { viewAs: viewing } = useSession()
  return viewing && (
    <Glass style={{ borderRadius: 999, paddingLeft: 18, paddingRight: 14 }}>
      <Row><Sun /><Grow><T weight={600} size={15}>Viewing as {roleNames[viewing]}</T></Grow><Link title="Stop" onPress={() => viewAs(null)} /></Row>
    </Glass>
  )
}
