import { Lock } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { useChange, type Output } from '../lib/api'
import { day, plural } from '../lib/format'
import { Button, Field, Grow, Panel, Problem, Row, T, color } from '../ui'

type NotesProps = { personId: string; notes: Output<'getPerson'>['notes']; readable: boolean }

/** Private notes. Visitation workers can leave one, and only the pastor can read them. */
export function Notes({ personId, notes, readable }: NotesProps) {
  const [draft, setDraft] = useState('')
  const add = useChange('addNote', () => setDraft(''))
  return (
    <Panel pad>
      <Row style={{ alignItems: 'flex-start' }}>
        <Grow>
          <T as="h2">{readable ? "Pastor's notes" : 'Note for the pastor'}</T>
          <T as="small">
            {readable
              ? `${plural(notes.length, 'note')}. Only the pastor can read these`
              : "Only the pastor can read it. You won't see it again"}
          </T>
        </Grow>
        <Lock size={20} color={color.blue} />
      </Row>
      {notes.map(({ id, body, author, createdAt }) => (
        <View key={id}>
          <T as="small">
            {day(createdAt)}
            {author && `, ${author}`}
          </T>
          <T>{body}</T>
        </View>
      ))}
      <Field title="New note" multiline value={draft} onChangeText={setDraft} />
      <Button
        title="Save note"
        disabled={!draft.trim() || add.isPending}
        onPress={() => add.mutate({ personId, body: draft })}
      />
      <Problem error={add.error} />
    </Panel>
  )
}
