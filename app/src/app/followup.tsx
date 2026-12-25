import { router } from 'expo-router'
import { useState } from 'react'
import { useAction, useChange } from '../lib/api'
import { plural } from '../lib/format'
import { Avatar, Button, Done, Grow, Panel, Problem, Row, Screen, Segments, T, Tag, Tap } from '../ui'
import { Options, Sheet } from '../ui'

export default function FollowUp() {
  const { data: church } = useAction('getChurch')
  const { data: absent, error } = useAction('listAbsent')
  const { data: staff = [] } = useAction('listStaff')
  const [asking, setAsking] = useState<string>()
  const saveChurch = useChange('saveChurch')
  const assign = useChange('assignVisit')
  const snooze = useChange('snoozeAbsence')

  return (
    <Screen title="Follow up" back width={760}>
      <T as="h3">Weeks away before someone shows up here</T>
      {church && (
        <Segments
          value={church.absenceWeeks}
          onChange={(absenceWeeks) => saveChurch.mutate({ absenceWeeks })}
          options={[2, 3, 4, 6].map((weeks) => ({ name: String(weeks), value: weeks }))}
        />
      )}
      <Problem error={error ?? saveChurch.error ?? assign.error ?? snooze.error} />
      {absent?.length === 0 && (
        <Panel pad>
          <T>Everyone has been here or checked on.</T>
        </Panel>
      )}
      {absent?.map(({ id, name, weeksAway, weeksPresent, phone, visitors }) => (
        <Panel key={id} pad>
          <Tap onPress={() => router.push(`/person/${id}`)}>
            <Row>
              <Avatar name={name} />
              <Grow>
                <T as="name">{name ?? 'Unnamed'}</T>
                <T as="small">
                  {weeksPresent} of 13 weeks before that{phone && `. ${phone}`}
                </T>
              </Grow>
              <Tag bg="#fff0c4" fg="#664700">
                {plural(weeksAway, 'week')}
              </Tag>
            </Row>
          </Tap>
          {visitors.map((visitor) => (
            <Done key={visitor.id}>{`${visitor.name} is visiting`}</Done>
          ))}
          <Row wrap gap={8}>
            {!visitors.length && (
              <Button kind="main" title="Ask someone to visit" style={{ flexGrow: 1 }} onPress={() => setAsking(id)} />
            )}
            <Button
              title="Checked on"
              style={{ flexGrow: 1 }}
              onPress={() => snooze.mutate({ personId: id, weeks: 2 })}
            />
            <Button
              title="Wait 4 weeks"
              style={{ flexGrow: 1 }}
              onPress={() => snooze.mutate({ personId: id, weeks: 4 })}
            />
          </Row>
        </Panel>
      ))}
      <Sheet title="Who can visit?" open={!!asking} onClose={() => setAsking(undefined)}>
        <Options
          options={staff
            .filter(({ roles }) => roles.some((role) => ['pastor', 'admin', 'visitation'].includes(role)))
            .map(({ id, name }) => ({ value: id, name }))}
          onPick={(userId) => {
            assign.mutate({ personId: asking!, userId })
            setAsking(undefined)
          }}
        />
      </Sheet>
    </Screen>
  )
}
