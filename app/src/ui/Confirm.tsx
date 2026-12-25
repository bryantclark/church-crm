import { useState } from 'react'
import { Button } from './buttons'
import { Panel, Row } from './layout'
import { T } from './text'

/** A button for something that cannot be undone. It explains what will happen and asks again. */
export function Confirm({
  title,
  about,
  action = title,
  onConfirm,
}: {
  title: string
  about: string
  /** What the second button says. */
  action?: string
  onConfirm: () => void
}) {
  const [asking, setAsking] = useState(false)
  if (!asking) return <Button kind="danger" title={title} onPress={() => setAsking(true)} />
  return (
    <Panel pad>
      <T>{about}</T>
      <Row>
        <Button
          kind="stop"
          title={action}
          style={{ flex: 1 }}
          onPress={() => {
            setAsking(false)
            onConfirm()
          }}
        />
        <Button title="Cancel" onPress={() => setAsking(false)} />
      </Row>
    </Panel>
  )
}
