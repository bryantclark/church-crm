import { useLocalSearchParams } from 'expo-router'
import { PersonCard } from '../../cards/PersonCard'
import { Screen } from '../../ui'

export default function Person() {
  const { id, edit } = useLocalSearchParams<{ id: string; edit?: string }>()
  return (
    <Screen back width={640}>
      <PersonCard id={id} startEditing={!!edit} />
    </Screen>
  )
}
