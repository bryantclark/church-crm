import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular'
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium'
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold'
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold'
import { QueryClientProvider } from '@tanstack/react-query'
import { useFonts } from 'expo-font'
import { DefaultTheme, router, Stack, ThemeProvider, type ErrorBoundaryProps } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useEffect } from 'react'
import { Platform } from 'react-native'
import { queries } from '../lib/api'
import { openArrival } from '../lib/arrival'
import { useMe } from '../lib/roles'
import { useSession } from '../lib/session'
import { useOuting } from '../outing/store'
import { Backdrop, Button, Loading, Notice, Panel, T } from '../ui'
import { SignOutButton } from '../ui/Account'
import { Centered } from '../ui/Centered'
import { ChooseChurch } from '../ui/ChooseChurch'
import { Shell } from '../ui/Shell'

const theme = { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: 'transparent' } }

export default function Layout() {
  const [ready] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold })
  return (
    <QueryClientProvider client={queries}>
      <StatusBar style="dark" />
      <ThemeProvider value={theme}>{ready ? <Pages /> : <Backdrop>{null}</Backdrop>}</ThemeProvider>
    </QueryClientProvider>
  )
}

/** Every page has to be listed. Expo opens any page left out to people who are signed out. */
const tabs = ['index', 'attendance', 'outings', 'visits', 'map', 'more']
const others = [
  'followup',
  'route',
  'meet',
  'plan',
  'fields',
  'access',
  'settings',
  'import',
  'suggestions/index',
  'suggestions/[batch]',
  'person/[id]',
  'house/[id]',
  'outing/[id]',
  'connect',
]
const quick = { animation: 'none' } as const

function Pages() {
  const { token } = useSession()
  const stack = (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={!!token}>
        {tabs.map((name) => (
          <Stack.Screen key={name} name={name} options={quick} />
        ))}
        {others.map((name) => (
          <Stack.Screen key={name} name={name} />
        ))}
      </Stack.Protected>
      <Stack.Screen name="sign-in" options={quick} />
    </Stack>
  )
  return token ? <SignedIn>{stack}</SignedIn> : stack
}

function SignedIn({ children }: { children: React.ReactNode }) {
  const { church, churches, hasFailed } = useMe()
  const { outing } = useOuting()
  // Without a signal, someone in the middle of an outing can still carry on.
  const stranded = !churches && hasFailed && outing?.id
  useEffect(() => {
    if (stranded) router.replace(`/outing/${stranded}`)
  }, [stranded])
  const isIn = !!church
  useEffect(() => {
    if (isIn) openArrival()
  }, [isIn])
  const connecting = Platform.OS === 'web' && window.location.pathname === '/connect'
  if (connecting) return children
  // The same shell either way, so a walk goes on when the signal comes back.
  if (church || stranded) return <Shell>{children}</Shell>
  if (churches) return <ChooseChurch churches={churches} />
  return hasFailed ? (
    <Centered title="Church Cards">
      <Notice>Can&apos;t reach the server. This page opens by itself once it answers.</Notice>
      <SignOutButton />
    </Centered>
  ) : (
    <Backdrop>
      <Loading />
    </Backdrop>
  )
}

/** Shown in place of a page that crashed. */
export function ErrorBoundary({ retry }: ErrorBoundaryProps) {
  return (
    <Centered title="Something went wrong">
      <Panel pad>
        <T>This page could not be shown. Nothing you saved is lost.</T>
        <Button kind="main" title="Try again" onPress={() => void retry()} />
      </Panel>
    </Centered>
  )
}
