import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular'
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium'
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold'
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold'
import { QueryClientProvider } from '@tanstack/react-query'
import { useFonts } from 'expo-font'
import { DefaultTheme, Stack, ThemeProvider } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { Platform } from 'react-native'
import { queries } from '../lib/api'
import { useMe } from '../lib/roles'
import { useSession } from '../lib/session'
import { Backdrop } from '../ui'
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
  const { church, isPending, error } = useMe()
  const connecting = Platform.OS === 'web' && window.location.pathname === '/connect'
  if (connecting) return children
  if (isPending) return <Backdrop>{null}</Backdrop>
  return church ? <Shell>{children}</Shell> : <ChooseChurch error={error} />
}
