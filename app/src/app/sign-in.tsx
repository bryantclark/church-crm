import { useMutation } from '@tanstack/react-query'
import { Redirect } from 'expo-router'
import { useState } from 'react'
import { Platform } from 'react-native'
import { sendCode, signIn } from '../lib/api'
import { setSession, useSession } from '../lib/session'
import { Button, Field, Link, Panel, Problem, T } from '../ui'
import { Centered } from '../ui/Centered'

/** Set when an assistant sent the person here to connect. */
const waiting =
  Platform.OS === 'web' && window.location.search.includes('client_id=') ? window.location.search.slice(1) : undefined

export default function SignIn() {
  const { token, server } = useSession()
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const send = useMutation({ mutationFn: () => sendCode(email.trim()) })
  const enter = useMutation({
    mutationFn: () => signIn(email.trim(), code.trim(), waiting),
    onSuccess: (next) => {
      if (next) window.location.href = next
    },
  })
  const [address, setAddress] = useState(server)
  const use = (clean: string) => {
    setAddress(clean)
    setSession({ server: clean })
  }
  if (token && !waiting) return <Redirect href="/" />
  if (!server || address !== server) {
    return (
      <Centered title="Church Cards">
        <Panel pad>
          <Field
            title="Your church's web address"
            placeholder="https://cards.mychurch.org"
            inputMode="url"
            autoCapitalize="none"
            value={address}
            onChangeText={setAddress}
          />
          <Button
            kind="main"
            title="Continue"
            disabled={!/^https?:\/\/.+/.test(address.trim())}
            onPress={() => use(address.trim().replace(/\/+$/, ''))}
          />
        </Panel>
      </Centered>
    )
  }
  if (!send.isSuccess) {
    return (
      <Centered title="Church Cards">
        <Panel pad>
          <Field
            title="Your email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            value={email}
            onChangeText={setEmail}
            onSubmitEditing={() => send.mutate()}
            autoFocus
          />
          <Button
            kind="main"
            title="Email me a code"
            disabled={!/.+@.+\..+/.test(email) || send.isPending}
            onPress={() => send.mutate()}
          />
          <Problem error={send.error} />
        </Panel>
        {Platform.OS !== 'web' && <Link title="Use a different church" onPress={() => setAddress('')} />}
      </Centered>
    )
  }
  return (
    <Centered title="Check your email">
      <Panel pad>
        <T>We sent an 8-digit code to {email.trim()}.</T>
        <Field
          title="Code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={8}
          value={code}
          onChangeText={setCode}
          onSubmitEditing={() => enter.mutate()}
          autoFocus
        />
        <Button
          kind="main"
          title="Sign in"
          disabled={code.length < 8 || enter.isPending}
          onPress={() => enter.mutate()}
        />
        <Problem error={enter.error} />
      </Panel>
      <Link
        title="Use a different email"
        onPress={() => {
          send.reset()
          enter.reset()
          setCode('')
        }}
      />
    </Centered>
  )
}
