import { router } from 'expo-router'
import { useAction } from '../../lib/api'
import { nameOf, plural } from '../../lib/format'
import { Grow, Item, List, Problem, Screen, T } from '../../ui'

const titles = {
  look: 'People to look at',
  visit: 'Ask someone to visit',
  route: 'Plan a trip',
  meet: 'Find a meeting place',
}

export default function Suggestions() {
  const { data: suggestions, error } = useAction('listSuggestions')
  return (
    <Screen title="Suggestions" back width={760}>
      <Problem error={error} />
      {suggestions && (
        <List
          items={suggestions}
          empty="Nothing right now. Connect an assistant from Settings, and its ideas show up here for you to approve."
          render={({ batchId, action, reason, people }, first) => (
            <Item key={batchId} first={first} next onPress={() => router.push(`/suggestions/${batchId}`)}>
              <Grow>
                <T as="name">{titles[action]}</T>
                <T as="small" numberOfLines={2}>
                  {people.map(({ name }) => nameOf(name)).join(', ')}
                </T>
                <T as="small">{reason || plural(people.length, 'person', 'people')}</T>
              </Grow>
            </Item>
          )}
        />
      )}
    </Screen>
  )
}
