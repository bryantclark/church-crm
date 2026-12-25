import { useAction, useChange, type Output } from '../lib/api'
import { dayTime } from '../lib/format'
import { canVisit } from '../lib/roles'
import { Grow, Link, Panel, Problem, Row, Select, T } from '../ui'

type AssignProps = { personId: string; assignments: Output<'getPerson'>['assignments'] }

/** Who is visiting someone, and a way to ask one more. */
export function Assign({ personId, assignments }: AssignProps) {
  const { data: staff = [] } = useAction('listStaff')
  const assign = useChange('assignVisit')
  const cancel = useChange('cancelVisit')
  const visitors = staff.filter((one) => canVisit(one) && !assignments.some(({ userId }) => userId === one.id))
  return (
    <Panel pad>
      {assignments.map(({ id, name, startsAt }) => (
        <Row key={id}>
          <Grow>
            <T weight={600}>{name} is visiting</T>
            {startsAt && <T as="small">{dayTime(startsAt)}</T>}
          </Grow>
          <Link title="Cancel" onPress={() => cancel.mutate({ id })} />
        </Row>
      ))}
      <Select<string | null>
        title={assignments.length ? 'Also ask' : 'Ask someone to visit'}
        value={null}
        placeholder="Choose someone"
        options={visitors.map(({ id, name }) => ({ value: id, name }))}
        onChange={(userId) => userId && assign.mutate({ personId, userId })}
      />
      <Problem error={assign.error ?? cancel.error} />
    </Panel>
  )
}
