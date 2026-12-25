import { useMutation } from '@tanstack/react-query'
import { Platform } from 'react-native'
import { post, useAction } from '../lib/api'
import { roleNames } from '../lib/roles'
import { Button, Panel, Problem, T } from '../ui'
import { Centered } from '../ui/Centered'

const query = Platform.OS === 'web' ? window.location.search.slice(1) : ''

/** Where the assistant's key will be sent. An assistant could make up its name, but not this. */
const site = new URL(new URLSearchParams(query).get('redirect_uri') ?? 'https://unknown').hostname

/** Asks a pastor or admin before an assistant such as Claude connects. */
export default function Connect() {
  const { data: churches = [] } = useAction('churches')
  const led = churches.filter(({ roles }) => roles.includes('pastor') || roles.includes('admin'))
  const church = led.find(({ assistants }) => assistants)
  const answer = useMutation({
    mutationFn: (accept: boolean) => post<{ url: string }>('/api/auth/oauth2/consent', { accept, oauth_query: query }),
    onSuccess: ({ result }) => {
      window.location.href = result.url
    },
  })
  return (
    <Centered title="Connect your assistant?">
      <Panel pad>
        <T>
          <T weight={700}>{site}</T> is asking. If you did not start this yourself, or do not know that name, choose
          Cancel.
        </T>
        {church ? (
          <T>It can help plan visits and spot people who are drifting away from {church.name}.</T>
        ) : led.length ? (
          <T>
            Assistants are turned off. A pastor can turn them on in Church Cards, under Settings. Then connect again.
          </T>
        ) : (
          <T>
            Only a {roleNames.pastor.toLowerCase()} or {roleNames.admin.toLowerCase()} can connect an assistant.
          </T>
        )}
        <T>
          <T weight={600}>It sees:</T> attendance patterns and rough travel times, with a code in place of each person.
        </T>
        <T>
          <T weight={600}>It never sees:</T> names, addresses, phone numbers or notes. You see those in Church Cards.
        </T>
        <T as="small">
          Visits you add to your calendar show real names there. An assistant that can read your calendar will see
          those.
        </T>
        <Button
          kind="main"
          title="Connect"
          disabled={!church || answer.isPending}
          onPress={() => answer.mutate(true)}
        />
        <Button title="Cancel" disabled={answer.isPending} onPress={() => answer.mutate(false)} />
        <Problem error={answer.error} />
      </Panel>
    </Centered>
  )
}
