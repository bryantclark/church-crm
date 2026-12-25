import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular'
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium'
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold'
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold'
import { QueryClientProvider } from '@tanstack/react-query'
import { useFonts } from 'expo-font'
import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { queries } from '../lib/api'
import { useMe } from '../lib/roles'
import { useSession } from '../lib/session'
import { Shell } from '../ui/Shell'
import { ChooseChurch } from '../ui/ChooseChurch'
import { Backdrop } from '../ui'

export default function Layout() {
  const [ready] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold })
  return (
    <QueryClientProvider client={queries}>
      <StatusBar style="dark" />
      {ready ? <Pages /> : <Backdrop>{null}</Backdrop>}
    </QueryClientProvider>
  )
}

const quick = { animation: 'none' } as const

function Pages() {
  const { token } = useSession()
  const stack = (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={!!token}>
        {['index', 'attendance', 'outings', 'visits', 'map', 'more'].map((name) => <Stack.Screen key={name} name={name} options={quick} />)}
      </Stack.Protected>
      <Stack.Screen name="sign-in" options={quick} />
      <Stack.Screen name="connect" options={quick} />
    </Stack>
  )
  return token ? <SignedIn>{stack}</SignedIn> : stack
}

function SignedIn({ children }: { children: React.ReactNode }) {
  const { church, isPending, error } = useMe()
  const connecting = typeof window !== 'undefined' && window.location?.pathname === '/connect'
  if (connecting) return children
  if (isPending) return <Backdrop>{null}</Backdrop>
  return church ? <Shell>{children}</Shell> : <ChooseChurch error={error} />
}
